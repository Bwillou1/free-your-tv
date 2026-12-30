#!/usr/bin/env python3
"""
Local packager & drag-and-drop builder for FreeYourTV.

Allows fork maintainers and local users to test custom configurations
(forkSources, customBlocklist, siteBlocklist, siteConfig) and compile
packages locally into dist-local/ without pushing anything to GitHub.

Modes:
  1. Localhost UI (default):
       python3 scripts/local-builder.py
     Opens http://127.0.0.1:8787 with a drag-and-drop config editor and
     1-click build + download for Web, LG webOS, Samsung Tizen, Android TV, and Roku.

  2. CLI mode:
       python3 scripts/local-builder.py --target webos --config my-local-config.json
       python3 scripts/local-builder.py --target all
"""

from __future__ import annotations

import argparse
import html
import json
import os
import shutil
import subprocess
import sys
import threading
import urllib.parse
import webbrowser
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "dist-local"

FORK_SOURCES_PATH = ROOT / "src" / "config" / "forkSources.ts"
CUSTOM_BLOCKLIST_PATH = ROOT / "src" / "streams" / "customBlocklist.ts"
SITE_BLOCKLIST_PATH = ROOT / "site" / "blocklist.json"
SITE_CONFIG_PATH = ROOT / "site" / "config.json"

ALL_TARGETS = ("web", "webos", "tizen", "android", "roku")

BUILD_LOCK = threading.Lock()


def run_cmd(cmd: list[str], logs: list[str], env: dict[str, str] | None = None) -> bool:
    logs.append(f"$ {' '.join(cmd)}")
    proc = subprocess.run(
        cmd,
        cwd=str(ROOT),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    if proc.stdout:
        logs.extend(proc.stdout.rstrip().splitlines())
    if proc.returncode != 0:
        logs.append(f"[ERROR] Command exited with code {proc.returncode}")
        return False
    return True


def zip_directory(src_dir: Path, zip_path: Path, exclude_names: set[str] | None = None) -> None:
    exclude = exclude_names or set()
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in sorted(src_dir.rglob("*")):
            if not file_path.is_file():
                continue
            if any(part in exclude for part in file_path.parts):
                continue
            zf.write(file_path, file_path.relative_to(src_dir))


def apply_local_overrides(config_data: dict[str, Any], logs: list[str]) -> dict[Path, str]:
    """Temporarily apply local JSON overrides and return original file contents."""
    backups: dict[Path, str] = {}

    def backup_and_write(path: Path, content: str) -> None:
        if path.exists() and path not in backups:
            backups[path] = path.read_text(encoding="utf-8")
        path.write_text(content, encoding="utf-8")

    fork_sources = config_data.get("forkSources")
    if isinstance(fork_sources, list) and len(fork_sources) > 0:
        logs.append(f"[override] Applying {len(fork_sources)} forkSources entries")
        ts_payload = (
            "// Temporary local build override (restored automatically after build)\n"
            "export interface ForkSourceEntry {\n"
            "  id?: string;\n"
            "  name: string;\n"
            "  url: string;\n"
            "  country?: string;\n"
            "  languages?: string[];\n"
            "  categories?: string[];\n"
            "  logo?: string;\n"
            "}\n\n"
            f"export const FORK_SOURCES: readonly ForkSourceEntry[] = {json.dumps(fork_sources, indent=2)};\n"
        )
        backup_and_write(FORK_SOURCES_PATH, ts_payload)

    custom_blocklist = config_data.get("customBlocklist")
    if isinstance(custom_blocklist, list) and len(custom_blocklist) > 0:
        logs.append(f"[override] Applying {len(custom_blocklist)} customBlocklist entries")
        orig = CUSTOM_BLOCKLIST_PATH.read_text(encoding="utf-8")
        marker = "export const CUSTOM_BLOCKLIST: readonly LocalBlocklistEntry[] = [];"
        if marker in orig:
            updated = orig.replace(
                marker,
                f"export const CUSTOM_BLOCKLIST: readonly LocalBlocklistEntry[] = {json.dumps(custom_blocklist, indent=2)};",
            )
            backup_and_write(CUSTOM_BLOCKLIST_PATH, updated)

    site_blocklist = config_data.get("siteBlocklist")
    if isinstance(site_blocklist, list) and len(site_blocklist) > 0:
        logs.append(f"[override] Merging {len(site_blocklist)} siteBlocklist entries")
        existing = json.loads(SITE_BLOCKLIST_PATH.read_text(encoding="utf-8"))
        merged = existing + site_blocklist
        backup_and_write(SITE_BLOCKLIST_PATH, json.dumps(merged, indent=2) + "\n")

    site_config = config_data.get("siteConfig")
    if isinstance(site_config, dict) and len(site_config) > 0:
        logs.append("[override] Merging siteConfig overrides")
        existing_cfg = json.loads(SITE_CONFIG_PATH.read_text(encoding="utf-8"))
        for k, v in site_config.items():
            if isinstance(v, dict) and isinstance(existing_cfg.get(k), dict):
                existing_cfg[k] = {**existing_cfg[k], **v}
            else:
                existing_cfg[k] = v
        backup_and_write(SITE_CONFIG_PATH, json.dumps(existing_cfg, indent=2) + "\n")

    return backups


def restore_backups(backups: dict[Path, str], logs: list[str]) -> None:
    for path, content in backups.items():
        path.write_text(content, encoding="utf-8")
    if backups:
        logs.append(f"[cleanup] Restored {len(backups)} original repository file(s)")


def build_targets(
    targets: list[str],
    config_data: dict[str, Any] | None = None,
    keep_overrides: bool = False,
) -> dict[str, Any]:
    """Build selected targets into dist-local/ and return status, logs, and artifacts."""
    logs: list[str] = []
    artifacts: list[str] = []
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    backups: dict[Path, str] = {}

    if "all" in targets:
        targets = list(ALL_TARGETS)

    with BUILD_LOCK:
        try:
            if config_data:
                backups = apply_local_overrides(config_data, logs)

            needs_web = any(t in ("web", "webos", "tizen", "android") for t in targets)
            if needs_web:
                build_env = {**os.environ, "FYTV_UNOFFICIAL_FORK": "1"} if config_data else None
                if not run_cmd(["npm", "run", "build"], logs, env=build_env):
                    return {"ok": False, "logs": logs, "artifacts": artifacts}

            if "web" in targets:
                out_zip = OUT_DIR / "free-your-tv-web-local.zip"
                zip_directory(ROOT / "dist", out_zip, {".DS_Store"})
                artifacts.append(out_zip.name)
                logs.append(f"[ok] Built {out_zip}")

            if "webos" in targets:
                if run_cmd([sys.executable, "scripts/webos/package-ipk.py"], logs):
                    ipks = sorted((ROOT / "dist-webos").glob("*.ipk"))
                    if ipks:
                        dst = OUT_DIR / ipks[-1].name
                        shutil.copy2(ipks[-1], dst)
                        artifacts.append(dst.name)
                        logs.append(f"[ok] Built {dst}")
                    else:
                        logs.append("[warn] dist-webos/staging/ ready (ares-package not installed for .ipk)")
                else:
                    return {"ok": False, "logs": logs, "artifacts": artifacts}

            if "tizen" in targets:
                out_wgt = OUT_DIR / "free-your-tv-tizen-unsigned-local.wgt"
                if run_cmd([sys.executable, "scripts/tizen/package-wgt.py", "--output", str(out_wgt)], logs):
                    artifacts.append(out_wgt.name)
                    logs.append(f"[ok] Built {out_wgt}")
                else:
                    return {"ok": False, "logs": logs, "artifacts": artifacts}

            if "android" in targets:
                if run_cmd([sys.executable, "scripts/android/build-apk.py"], logs):
                    apk = ROOT / "dist-android" / "FreeYourTV.apk"
                    if apk.exists():
                        dst = OUT_DIR / "free-your-tv-android-tv-local.apk"
                        shutil.copy2(apk, dst)
                        artifacts.append(dst.name)
                        logs.append(f"[ok] Built {dst}")
                else:
                    return {"ok": False, "logs": logs, "artifacts": artifacts}

            if "roku" in targets:
                out_roku = OUT_DIR / "free-your-tv-roku-local.zip"
                roku_dir = ROOT / "roku"
                with zipfile.ZipFile(out_roku, "w", compression=zipfile.ZIP_DEFLATED) as zf:
                    for item in ("manifest", "source", "components", "data", "images", "locale"):
                        p = roku_dir / item
                        if p.is_file():
                            zf.write(p, p.relative_to(roku_dir))
                        elif p.is_dir():
                            for f in sorted(p.rglob("*")):
                                if f.is_file() and f.name != ".DS_Store" and "__MACOSX" not in f.parts:
                                    zf.write(f, f.relative_to(roku_dir))
                artifacts.append(out_roku.name)
                logs.append(f"[ok] Built {out_roku}")

            return {"ok": True, "logs": logs, "artifacts": artifacts}
        finally:
            if not keep_overrides:
                restore_backups(backups, logs)


UI_HTML = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>FreeYourTV Local Builder</title>
  <style>
    :root { color-scheme: dark; }
    body {
      margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #09090b; color: #f4f4f5; padding: 32px; line-height: 1.5;
    }
    .wrap { max-width: 820px; margin: 0 auto; }
    h1 { margin: 0 0 8px; font-size: 26px; }
    p.sub { color: #a1a1aa; margin: 0 0 24px; }
    .card {
      background: #18181b; border: 1px solid #27272a; border-radius: 12px;
      padding: 20px; margin-bottom: 18px;
    }
    .drop {
      border: 2px dashed #3f3f46; border-radius: 10px; padding: 24px;
      text-align: center; color: #a1a1aa; cursor: pointer; margin-bottom: 12px;
      transition: border-color .15s, background .15s;
    }
    .drop.over { border-color: #22c55e; background: rgba(34,197,94,.08); color: #f4f4f5; }
    textarea {
      width: 100%; min-height: 170px; background: #09090b; color: #e4e4e7;
      border: 1px solid #27272a; border-radius: 8px; padding: 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px;
      box-sizing: border-box;
    }
    .targets { display: flex; flex-wrap: wrap; gap: 12px; margin: 12px 0; }
    .targets label {
      display: flex; align-items: center; gap: 8px; background: #09090b;
      border: 1px solid #27272a; border-radius: 8px; padding: 8px 12px; cursor: pointer;
    }
    .row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
    button {
      background: #f4f4f5; color: #09090b; border: 0; border-radius: 8px;
      padding: 10px 18px; font-weight: 600; cursor: pointer; font-size: 14px;
    }
    button.secondary { background: #27272a; color: #f4f4f5; }
    button:disabled { opacity: .5; cursor: wait; }
    pre {
      background: #09090b; border: 1px solid #27272a; border-radius: 8px;
      padding: 12px; overflow: auto; max-height: 280px; font-size: 12px; color: #d4d4d8;
    }
    a.dl {
      display: inline-block; margin: 4px 8px 4px 0; padding: 8px 12px;
      background: #14532d; color: #dcfce7; border-radius: 8px; text-decoration: none;
      font-size: 13px; font-weight: 600;
    }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>FreeYourTV Local Builder</h1>
    <p class="sub">Build customized packages locally into <code>dist-local/</code> without pushing anything to GitHub.</p>

    <div class="card">
      <div id="drop" class="drop">
        Drag &amp; drop a local <code>.json</code> config file here, or click to browse (optional)
        <input id="fileInput" type="file" accept=".json,application/json" hidden />
      </div>
      <div class="row" style="margin-bottom:8px;">
        <button type="button" class="secondary" id="tplBtn">Load Example Template</button>
        <button type="button" class="secondary" id="clearBtn">Clear</button>
      </div>
      <textarea id="cfg" placeholder='Optional JSON overrides: { "forkSources": [], "customBlocklist": [] }'></textarea>
    </div>

    <div class="card">
      <strong>Target formats</strong>
      <div class="targets">
        <label><input type="checkbox" value="web" checked /> Web (.zip)</label>
        <label><input type="checkbox" value="webos" checked /> LG webOS (.ipk)</label>
        <label><input type="checkbox" value="tizen" /> Samsung Tizen (.wgt)</label>
        <label><input type="checkbox" value="android" /> Android TV (.apk)</label>
        <label><input type="checkbox" value="roku" /> Roku (.zip)</label>
      </div>
      <div class="row">
        <button type="button" id="buildBtn">Build Locally</button>
        <span id="status" style="color:#a1a1aa;font-size:13px;"></span>
      </div>
    </div>

    <div class="card">
      <strong>Output packages &amp; build log</strong>
      <div id="downloads" style="margin:10px 0;"></div>
      <pre id="logs">Ready.</pre>
    </div>
  </div>
  <script>
    const drop = document.getElementById('drop');
    const fileInput = document.getElementById('fileInput');
    const cfg = document.getElementById('cfg');
    const statusEl = document.getElementById('status');
    const logsEl = document.getElementById('logs');
    const dlEl = document.getElementById('downloads');
    const buildBtn = document.getElementById('buildBtn');

    const loadFile = (file) => {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => { cfg.value = String(reader.result || ''); };
      reader.readAsText(file);
    };
    drop.onclick = () => fileInput.click();
    fileInput.onchange = () => loadFile(fileInput.files[0]);
    drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = (e) => {
      e.preventDefault();
      drop.classList.remove('over');
      loadFile(e.dataTransfer.files[0]);
    };

    document.getElementById('tplBtn').onclick = () => {
      cfg.value = JSON.stringify({
        forkSources: [
          {
            name: "Example Local Channel",
            url: "https://example.org/stream/index.m3u8",
            country: "CA",
            languages: ["fra"],
            categories: ["general"]
          }
        ],
        customBlocklist: [
          { channel: "Example Blocked Channel", reason: "local-policy", ref: "local" }
        ]
      }, null, 2);
    };
    document.getElementById('clearBtn').onclick = () => { cfg.value = ''; };

    buildBtn.onclick = async () => {
      const targets = [...document.querySelectorAll('.targets input:checked')].map(el => el.value);
      if (targets.length === 0) {
        statusEl.textContent = 'Select at least one target format.';
        return;
      }
      let configData = null;
      if (cfg.value.trim()) {
        try { configData = JSON.parse(cfg.value); }
        catch (err) { statusEl.textContent = 'Invalid JSON: ' + err.message; return; }
      }
      buildBtn.disabled = true;
      statusEl.textContent = 'Building locally...';
      dlEl.innerHTML = '';
      logsEl.textContent = 'Running build...';
      try {
        const res = await fetch('/api/build', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targets, configData })
        });
        const data = await res.json();
        logsEl.textContent = (data.logs || []).join('\\n') || 'Done.';
        statusEl.textContent = data.ok ? 'Build complete!' : 'Build finished with errors.';
        dlEl.innerHTML = (data.artifacts || [])
          .map(name => `<a class="dl" href="/download/${encodeURIComponent(name)}">${name}</a>`)
          .join('');
      } catch (err) {
        statusEl.textContent = 'Request failed: ' + err.message;
      } finally {
        buildBtn.disabled = false;
      }
    };
  </script>
</body>
</html>
"""


class LocalBuilderHandler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        return

    def _send_json(self, code: int, payload: dict[str, Any]) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/":
            raw = UI_HTML.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return

        if parsed.path.startswith("/download/"):
            filename = Path(urllib.parse.unquote(parsed.path[len("/download/"):])).name
            target = (OUT_DIR / filename).resolve()
            if not target.is_file() or target.parent != OUT_DIR.resolve():
                self.send_error(404, html.escape("Artifact not found"))
                return
            data = target.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return

        self.send_error(404, "Not found")

    def do_POST(self) -> None:  # noqa: N802
        if self.path != "/api/build":
            self.send_error(404, "Not found")
            return
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length) if length > 0 else b"{}"
        try:
            req = json.loads(body.decode("utf-8"))
        except json.JSONDecodeError as exc:
            self._send_json(400, {"ok": False, "logs": [f"Invalid JSON: {exc}"], "artifacts": []})
            return

        targets = [t for t in req.get("targets", []) if t in ALL_TARGETS or t == "all"]
        if not targets:
            self._send_json(400, {"ok": False, "logs": ["No valid targets selected."], "artifacts": []})
            return

        result = build_targets(targets, req.get("configData"), keep_overrides=False)
        self._send_json(200 if result["ok"] else 500, result)


def main() -> int:
    parser = argparse.ArgumentParser(description="FreeYourTV local packager and drag-and-drop builder")
    parser.add_argument(
        "--target",
        nargs="+",
        choices=[*ALL_TARGETS, "all"],
        help="Target format(s) to build in CLI mode (omit to launch localhost UI)",
    )
    parser.add_argument("--config", type=Path, help="Optional JSON file with local overrides")
    parser.add_argument("--keep", action="store_true", help="Keep temporary source overrides after CLI build")
    parser.add_argument("--ui", action="store_true", help="Start the localhost drag-and-drop web UI")
    parser.add_argument("--port", type=int, default=8787, help="Port for the localhost UI (default: 8787)")
    parser.add_argument("--no-open", action="store_true", help="Do not open browser automatically in UI mode")
    args = parser.parse_args()

    if args.target and not args.ui:
        cfg_data = None
        if args.config:
            cfg_data = json.loads(args.config.read_text(encoding="utf-8"))
        result = build_targets(args.target, cfg_data, keep_overrides=args.keep)
        for line in result["logs"]:
            print(line)
        return 0 if result["ok"] else 1

    server = ThreadingHTTPServer(("127.0.0.1", args.port), LocalBuilderHandler)
    url = f"http://127.0.0.1:{args.port}/"
    print(f"FreeYourTV Local Builder running at {url} (Ctrl+C to stop)")
    if not args.no_open:
        threading.Timer(0.4, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
