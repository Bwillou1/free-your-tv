#!/usr/bin/env python3
"""
Offline demo and validation check for the Samsung Tizen TV package.

Zero external dependencies. Verifies config.xml, icon.png, native Tizen JS
bridge files, locale fallback coverage (en/fr/es/de), absence of hardcoded
stream URLs, and (if built) the dist-tizen/FreeYourTV.wgt archive.
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TIZEN_DIR = ROOT / "packaging" / "tizen"
WGT_PATH = ROOT / "dist-tizen" / "FreeYourTV.wgt"

STREAM_URL_RE = re.compile(r"https?://[^\s\"'<>]+\.(?:m3u8|m3u|mpd|ts)(?:\?[^\s\"'<>]*)?", re.IGNORECASE)


def main() -> int:
    errors: list[str] = []
    warnings: list[str] = []

    config_path = TIZEN_DIR / "config.xml"
    index_path = TIZEN_DIR / "index.html"
    icon_path = TIZEN_DIR / "icon.png"
    js_keys = TIZEN_DIR / "js" / "tizen-keys.js"
    js_platform = TIZEN_DIR / "js" / "tizen-platform.js"

    for required in (config_path, index_path, icon_path, js_keys, js_platform):
        if not required.is_file():
            errors.append(f"Missing required file: {required.relative_to(ROOT)}")

    app_info: dict[str, object] = {}
    if config_path.is_file():
        try:
            tree = ET.parse(config_path)
            root = tree.getroot()
            ns = {"w": "http://www.w3.org/ns/widgets", "t": "http://tizen.org/ns/widgets"}
            app = root.find("t:application", ns)
            privileges = [el.attrib.get("name", "") for el in root.findall("t:privilege", ns)]
            app_info = {
                "name": (root.findtext("w:name", default="", namespaces=ns)).strip(),
                "version": root.attrib.get("version", ""),
                "app_id": app.attrib.get("id", "") if app is not None else "",
                "package_id": app.attrib.get("package", "") if app is not None else "",
                "required_version": app.attrib.get("required_version", "") if app is not None else "",
                "privileges": privileges,
            }
            for priv in ("http://tizen.org/privilege/internet", "http://tizen.org/privilege/tv.inputdevice"):
                if priv not in privileges:
                    errors.append(f"config.xml missing privilege: {priv}")
        except ET.ParseError as exc:
            errors.append(f"Invalid config.xml: {exc}")

    # Verify 4-language startup fallback in index.html.
    locales_found: list[str] = []
    if index_path.is_file():
        html = index_path.read_text(encoding="utf-8")
        for loc in ("en:", "fr:", "es:", "de:"):
            if loc in html:
                locales_found.append(loc.rstrip(":"))
        if len(locales_found) != 4:
            errors.append(f"Expected 4 fallback locales (en/fr/es/de), found: {locales_found}")

    # Optional JS syntax check via Node if installed.
    node_bin = shutil.which("node")
    if node_bin:
        for js_file in (js_keys, js_platform):
            if js_file.is_file():
                res = subprocess.run([node_bin, "--check", str(js_file)], capture_output=True, text=True)
                if res.returncode != 0:
                    errors.append(f"JS syntax error in {js_file.name}: {res.stderr.strip()}")
    else:
        warnings.append("node not installed: skipped JS syntax check.")

    # Verify zero hardcoded stream URLs in packaging/tizen/.
    for path in TIZEN_DIR.rglob("*"):
        if path.is_file() and path.suffix.lower() in {".html", ".js", ".xml", ".json", ".md"}:
            text = path.read_text(encoding="utf-8", errors="ignore")
            hits = [
                h for h in STREAM_URL_RE.findall(text)
                if "example.org/" not in h.lower() and "example.com/" not in h.lower()
            ]
            if hits:
                errors.append(f"Hardcoded stream URL in {path.relative_to(ROOT)}: {hits[0]}")

    wgt_info: dict[str, object] = {"exists": WGT_PATH.is_file()}
    if WGT_PATH.is_file():
        with zipfile.ZipFile(WGT_PATH, "r") as zf:
            names = zf.namelist()
            wgt_info["entries"] = len(names)
            wgt_info["size_kb"] = round(WGT_PATH.stat().st_size / 1024, 1)
            wgt_info["has_config"] = "config.xml" in names
            wgt_info["has_app_bundle"] = "index.html" in names and "js/tizen-keys.js" in names
    else:
        warnings.append("dist-tizen/FreeYourTV.wgt not built yet. Run: python3 scripts/tizen/package-wgt.py --build")

    result = {
        "status": "PASS" if not errors else "FAIL",
        "app": app_info,
        "locales_fallback": locales_found,
        "wgt": wgt_info,
        "warnings": warnings,
        "errors": errors,
    }
    print(json.dumps(result, indent=2))
    return 0 if not errors else 1


if __name__ == "__main__":
    raise SystemExit(main())
