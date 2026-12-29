#!/usr/bin/env python3
"""
Offline demo and validation check for the FreeYourTV Android TV package.
"""

from __future__ import annotations

import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ANDROID_DIR = ROOT / "packaging" / "android-tv"
APK_PATH = ROOT / "dist-android" / "FreeYourTV.apk"

STREAM_URL_RE = re.compile(r"https?://[^\s\"'<>]+\.(?:m3u8|m3u|mpd|ts)(?:\?[^\s\"'<>]*)?", re.IGNORECASE)


def main() -> int:
    errors: list[str] = []
    warnings: list[str] = []

    manifest = ANDROID_DIR / "app" / "src" / "main" / "AndroidManifest.xml"
    main_kt = ANDROID_DIR / "app" / "src" / "main" / "java" / "io" / "github" / "bwillou1" / "freeyourtv" / "MainActivity.kt"
    icon = ANDROID_DIR / "app" / "src" / "main" / "res" / "mipmap-xxxhdpi" / "ic_launcher.png"
    banner = ANDROID_DIR / "app" / "src" / "main" / "res" / "drawable" / "tv_banner.png"

    for req in (manifest, main_kt, icon, banner):
        if not req.is_file():
            errors.append(f"Missing required file: {req.relative_to(ROOT)}")

    manifest_ok = False
    if manifest.is_file():
        try:
            ET.parse(manifest)
            txt = manifest.read_text(encoding="utf-8")
            manifest_ok = "LEANBACK_LAUNCHER" in txt and "INTERNET" in txt
            if not manifest_ok:
                errors.append("AndroidManifest.xml missing LEANBACK_LAUNCHER or INTERNET permission")
        except ET.ParseError as exc:
            errors.append(f"Invalid AndroidManifest.xml: {exc}")

    for path in ANDROID_DIR.rglob("*"):
        if path.is_file() and path.suffix.lower() in {".xml", ".kt", ".gradle", ".html", ".js"}:
            txt = path.read_text(encoding="utf-8", errors="ignore")
            hits = [
                h for h in STREAM_URL_RE.findall(txt)
                if "example.org/" not in h.lower() and "example.com/" not in h.lower()
            ]
            if hits:
                errors.append(f"Hardcoded stream URL in {path.relative_to(ROOT)}: {hits[0]}")

    apk_info: dict[str, object] = {"exists": APK_PATH.is_file()}
    if APK_PATH.is_file():
        apk_info["size_mb"] = round(APK_PATH.stat().st_size / (1024 * 1024), 2)
    else:
        warnings.append("dist-android/FreeYourTV.apk not built yet. Run: python3 scripts/android/build-apk.py")

    result = {
        "status": "PASS" if not errors else "FAIL",
        "manifest_valid": manifest_ok,
        "has_icon": icon.is_file(),
        "has_banner": banner.is_file(),
        "apk": apk_info,
        "warnings": warnings,
        "errors": errors,
    }
    print(json.dumps(result, indent=2))
    return 0 if not errors else 1


if __name__ == "__main__":
    raise SystemExit(main())
