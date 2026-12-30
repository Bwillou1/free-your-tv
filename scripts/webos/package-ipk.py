#!/usr/bin/env python3
"""
Build a self-contained LG webOS TV staging folder and .ipk package for FreeYourTV.

Bundles packaging/webos/ and the compiled Vite app (dist/) into dist-webos/staging/,
verifies zero hardcoded stream URLs, and runs `ares-package` when installed.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[2]
WEBOS_SRC = ROOT / "packaging" / "webos"
DIST_SRC = ROOT / "dist"
OUT_DIR = ROOT / "dist-webos"
STAGING_DIR = OUT_DIR / "staging"

STREAM_URL_RE = re.compile(r"https?://[^\s\"'<>]+\.(?:m3u8|m3u|mpd|ts)(?:\?[^\s\"'<>]*)?", re.IGNORECASE)
INJECT_SNIPPET = '    <script src="./js/webos-keys.js"></script>\n'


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


def validate_appinfo(appinfo_path: Path) -> dict[str, str]:
    data = json.loads(appinfo_path.read_text(encoding="utf-8"))
    app_id = str(data.get("id", "")).strip()
    if not re.fullmatch(r"[a-z0-9][a-z0-9.-]{2,}", app_id):
        raise ValueError(f"Invalid webOS app id: {app_id!r}")
    if data.get("type") != "web":
        raise ValueError(f"Expected webOS app type 'web', got {data.get('type')!r}")
    return {
        "id": app_id,
        "version": str(data.get("version", "1.0.1")),
        "title": str(data.get("title", "free-your-tv")),
    }


def inject_webos_bridge(app_index: Path) -> None:
    html = app_index.read_text(encoding="utf-8")
    html = re.sub(r'\s+crossorigin(?:="[^"]*")?', "", html)
    html = re.sub(r'<style id="antiClickjack">.*?</style>', "", html, flags=re.DOTALL)
    if "webos-keys.js" not in html:
        if "</body>" in html:
            html = html.replace("</body>", INJECT_SNIPPET + "  </body>", 1)
        else:
            html = html + "\n" + INJECT_SNIPPET
    app_index.write_text(html, encoding="utf-8")


def run_build() -> None:
    print("Running npm run build...")
    subprocess.run(["npm", "run", "build"], cwd=ROOT, check=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Package FreeYourTV for LG webOS TV (.ipk)")
    parser.add_argument("--build", action="store_true", help="Run npm run build before packaging")
    args = parser.parse_args()

    if args.build or not (DIST_SRC / "index.html").is_file():
        run_build()

    appinfo_path = WEBOS_SRC / "appinfo.json"
    if not appinfo_path.is_file():
        print(f"ERROR: Missing {appinfo_path}", file=sys.stderr)
        return 1

    meta = validate_appinfo(appinfo_path)

    if STAGING_DIR.exists():
        shutil.rmtree(STAGING_DIR)
    STAGING_DIR.mkdir(parents=True, exist_ok=True)

    for item in WEBOS_SRC.iterdir():
        if item.name.lower() == "readme.md":
            continue
        dest = STAGING_DIR / item.name
        if item.is_dir():
            shutil.copytree(item, dest)
        else:
            shutil.copy2(item, dest)

    for item in DIST_SRC.iterdir():
        dest = STAGING_DIR / item.name
        if item.is_dir():
            if dest.exists():
                shutil.rmtree(dest)
            shutil.copytree(item, dest)
        else:
            shutil.copy2(item, dest)

    inject_webos_bridge(STAGING_DIR / "index.html")

    stream_hits = check_no_hardcoded_streams(STAGING_DIR)
    if stream_hits:
        print("ERROR: Hardcoded stream URLs detected:", file=sys.stderr)
        for hit in stream_hits[:10]:
            print(f"  - {hit}", file=sys.stderr)
        return 2

    ares_pkg = shutil.which("ares-package")
    if ares_pkg:
        subprocess.run([ares_pkg, str(STAGING_DIR), "-o", str(OUT_DIR)], check=True)
        ipk_name = f"{meta['id']}_{meta['version']}_all.ipk"
        ipk_path = OUT_DIR / ipk_name
        if ipk_path.is_file():
            size_kb = ipk_path.stat().st_size / 1024
            print(f"PASS: Built {meta['title']} v{meta['version']} ({meta['id']})")
            print(f"  IPK:     {ipk_path} ({size_kb:.1f} KB)")
            print(f"  Staging: {STAGING_DIR}")
            return 0

    print(f"PASS: Staged {meta['title']} v{meta['version']} ({meta['id']}) at {STAGING_DIR}")
    print("  Note: Install `@webos-tools/cli` (`npm install -g @webos-tools/cli`) and run `ares-package dist-webos/staging -o dist-webos` to generate the .ipk.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
