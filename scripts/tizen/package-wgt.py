#!/usr/bin/env python3
"""
Build a self-contained Samsung Tizen TV .wgt package for FreeYourTV.

Zero external Python dependencies. Bundles packaging/tizen/ and the compiled
Vite app (dist/) into dist-tizen/FreeYourTV.wgt and prepares dist-tizen/unsigned/
for signing with Tizen CLI (`tizen package -t wgt -s <profile>`).
"""

from __future__ import annotations

import argparse
import re
import shutil
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TIZEN_SRC = ROOT / "packaging" / "tizen"
DIST_SRC = ROOT / "dist"
OUT_DIR = ROOT / "dist-tizen"
STAGING_DIR = OUT_DIR / "unsigned"
WGT_PATH = OUT_DIR / "FreeYourTV.wgt"

STREAM_URL_RE = re.compile(r"https?://[^\s\"'<>]+\.(?:m3u8|m3u|mpd|ts)(?:\?[^\s\"'<>]*)?", re.IGNORECASE)
INJECT_SNIPPET = (
    '    <script src="./js/tizen-platform.js"></script>\n'
    '    <script src="./js/tizen-keys.js"></script>\n'
)


from urllib.parse import urlparse


def _is_allowed_public_index(raw_url: str) -> bool:
    host = (urlparse(raw_url).hostname or "").lower()
    if host in {"example.org", "www.example.org", "example.com", "www.example.com"}:
        return True
    if raw_url.lower() == "https://raw.githubusercontent.com/free-tv/iptv/master/playlist.m3u8":
        return True
    if raw_url.startswith("https://raw.githubusercontent.com/iptv-org/iptv/master/streams/${"):
        return True
    return False


def check_no_hardcoded_streams(folder: Path) -> list[str]:
    hits: list[str] = []
    text_exts = {".html", ".js", ".css", ".json", ".xml", ".md"}
    for path in folder.rglob("*"):
        if not path.is_file() or path.suffix.lower() not in text_exts:
            continue
        try:
            content = path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        for match in STREAM_URL_RE.findall(content):
            if _is_allowed_public_index(match):
                continue
            hits.append(f"{path.relative_to(ROOT)}: {match}")
    return hits


def validate_config_xml(config_path: Path) -> dict[str, str]:
    tree = ET.parse(config_path)
    root = tree.getroot()
    ns = {
        "w": "http://www.w3.org/ns/widgets",
        "t": "http://tizen.org/ns/widgets",
    }
    app = root.find("t:application", ns)
    if app is None:
        raise ValueError("Missing <tizen:application> element in config.xml")
    package_id = app.attrib.get("package", "")
    if not re.fullmatch(r"[A-Za-z0-9]{10}", package_id):
        raise ValueError(f"Tizen package ID must be 10 alphanumeric chars, got: {package_id!r}")
    name_el = root.find("w:name", ns)
    privileges = [el.attrib.get("name", "") for el in root.findall("t:privilege", ns)]
    required = {
        "http://tizen.org/privilege/internet",
        "http://tizen.org/privilege/tv.inputdevice",
    }
    missing = sorted(required - set(privileges))
    if missing:
        raise ValueError(f"Missing required Tizen privileges: {', '.join(missing)}")
    return {
        "app_id": app.attrib.get("id", ""),
        "package_id": package_id,
        "version": root.attrib.get("version", ""),
        "name": name_el.text.strip() if name_el is not None and name_el.text else "",
        "required_version": app.attrib.get("required_version", ""),
    }


def inject_tizen_bridge(app_index: Path) -> None:
    html = app_index.read_text(encoding="utf-8")
    # Strip crossorigin on local file:// asset tags for Samsung Tizen WebView compatibility.
    html = re.sub(r'\s+crossorigin(?:="[^"]*")?', "", html)
    # Remove anti-clickjacking hidden body fallback inside packaged native widget.
    html = re.sub(r'<style id="antiClickjack">.*?</style>', "", html, flags=re.DOTALL)
    if "tizen-keys.js" not in html:
        if "</body>" in html:
            html = html.replace("</body>", INJECT_SNIPPET + "  </body>", 1)
        else:
            html = html + "\n" + INJECT_SNIPPET
    app_index.write_text(html, encoding="utf-8")


def run_build() -> None:
    print("Running npm run build...")
    subprocess.run(["npm", "run", "build"], cwd=ROOT, check=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Package FreeYourTV as a self-contained Samsung Tizen .wgt")
    parser.add_argument("--build", action="store_true", help="Run npm run build before packaging")
    parser.add_argument("--output", type=Path, default=WGT_PATH, help="Output .wgt path")
    args = parser.parse_args()

    if args.build or not (DIST_SRC / "index.html").is_file():
        run_build()

    config_path = TIZEN_SRC / "config.xml"
    icon_path = TIZEN_SRC / "icon.png"
    if not config_path.is_file():
        print(f"ERROR: Missing {config_path}", file=sys.stderr)
        return 1
    if not icon_path.is_file():
        print(f"ERROR: Missing {icon_path}", file=sys.stderr)
        return 1

    meta = validate_config_xml(config_path)

    if STAGING_DIR.exists():
        shutil.rmtree(STAGING_DIR)
    STAGING_DIR.mkdir(parents=True, exist_ok=True)

    # Copy Tizen shell metadata & native JS bridge (exclude README.md and shell index.html).
    for item in TIZEN_SRC.iterdir():
        if item.name.lower() in {"readme.md", "index.html"}:
            continue
        dest = STAGING_DIR / item.name
        if item.is_dir():
            shutil.copytree(item, dest)
        else:
            shutil.copy2(item, dest)

    # Copy self-contained compiled web app directly to .wgt root (no redirect wrapper).
    for item in DIST_SRC.iterdir():
        dest = STAGING_DIR / item.name
        if item.is_dir():
            if dest.exists():
                shutil.rmtree(dest)
            shutil.copytree(item, dest)
        else:
            shutil.copy2(item, dest)
    inject_tizen_bridge(STAGING_DIR / "index.html")

    # Safety check: zero hardcoded stream URLs in staged Tizen package.
    stream_hits = check_no_hardcoded_streams(STAGING_DIR)
    if stream_hits:
        print("ERROR: Hardcoded stream URLs detected:", file=sys.stderr)
        for hit in stream_hits[:10]:
            print(f"  - {hit}", file=sys.stderr)
        return 2

    out_path = args.output.resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in sorted(STAGING_DIR.rglob("*")):
            if file_path.is_file():
                zf.write(file_path, file_path.relative_to(STAGING_DIR).as_posix())

    size_kb = out_path.stat().st_size / 1024
    print(f"PASS: Built {meta['name']} v{meta['version']} ({meta['app_id']}, Tizen >= {meta['required_version']})")
    print(f"  WGT:     {out_path} ({size_kb:.1f} KB)")
    print(f"  Staging: {STAGING_DIR}")
    print("  Note: Sign with `tizen package -t wgt -s <YOUR_PROFILE> -- dist-tizen/unsigned` before installing.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
