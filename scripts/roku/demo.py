#!/usr/bin/env python3
"""
demo.py - Safe dry-run / simulation mode for FreeYourTV on Roku.

Runs with NO TV, NO Wi-Fi, or while a VPN is active:
- Validates the roku/ folder (manifest, all XML files, all JSON files, locale parity)
- Verifies zero hardcoded .m3u/.m3u8/.mp4 stream URLs
- Builds the sideloadable zip entirely in memory and checks its root layout
- Prints a step-by-step simulation of what a real install would execute

Zero external dependencies (Python 3 standard library only).
"""

import argparse
import io
import json
import os
import re
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path


def flatten_keys(data: dict, prefix: str = "") -> set[str]:
    out = set()
    for k, v in data.items():
        path = f"{prefix}.{k}" if prefix else k
        if isinstance(v, dict):
            out |= flatten_keys(v, path)
        else:
            out.add(path)
    return out


def run_demo(roku_dir: Path) -> dict:
    errors = []
    warnings = []

    manifest_path = roku_dir / "manifest"
    manifest_info = {}
    if not manifest_path.is_file():
        errors.append("Missing roku/manifest")
    else:
        for line in manifest_path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                manifest_info[k.strip()] = v.strip()
        if manifest_info.get("rsg_version") != "1.3":
            warnings.append(f"Expected rsg_version=1.3, got {manifest_info.get('rsg_version')}")

    xml_count = 0
    for xf in sorted(roku_dir.rglob("*.xml")):
        xml_count += 1
        try:
            ET.parse(xf)
        except Exception as exc:
            errors.append(f"XML error in {xf.relative_to(roku_dir)}: {exc}")

    json_count = 0
    for jf in sorted(roku_dir.rglob("*.json")):
        json_count += 1
        try:
            json.loads(jf.read_text(encoding="utf-8"))
        except Exception as exc:
            errors.append(f"JSON error in {jf.relative_to(roku_dir)}: {exc}")

    # Locale parity check
    locale_dir = roku_dir / "locale"
    locale_parity = {}
    if (locale_dir / "en.json").is_file():
        base = flatten_keys(json.loads((locale_dir / "en.json").read_text(encoding="utf-8")))
        for loc in ("fr", "es", "de"):
            lf = locale_dir / f"{loc}.json"
            if lf.is_file():
                cur = flatten_keys(json.loads(lf.read_text(encoding="utf-8")))
                missing = sorted(base - cur)
                if missing:
                    warnings.append(f"Locale {loc} missing {len(missing)} key(s)")
                locale_parity[loc] = {"keys": len(cur), "missing": len(missing)}

    # Check zero hardcoded stream URLs
    stream_re = re.compile(r"https?://[^\"'\s]+\.(m3u8?|mp4|ts|mkv)", re.I)
    for sf in sorted(roku_dir.rglob("*.brs")):
        for idx, line in enumerate(sf.read_text(encoding="utf-8", errors="ignore").splitlines(), 1):
            if stream_re.search(line):
                errors.append(f"Hardcoded stream URL in {sf.relative_to(roku_dir)}:{idx}")

    # Build zip in memory
    buf = io.BytesIO()
    include = ["manifest", "source", "components", "data", "images", "locale"]
    file_count = 0
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for entry in include:
            p = roku_dir / entry
            if p.is_file():
                zf.write(p, entry)
                file_count += 1
            elif p.is_dir():
                for root, _, files in os.walk(p):
                    for fn in files:
                        if fn == ".DS_Store" or "__MACOSX" in root:
                            continue
                        full = Path(root) / fn
                        zf.write(full, str(full.relative_to(roku_dir)))
                        file_count += 1

    zip_bytes = buf.getvalue()
    with zipfile.ZipFile(io.BytesIO(zip_bytes), "r") as zf:
        has_root_manifest = "manifest" in zf.namelist()
    if not has_root_manifest:
        errors.append("manifest is missing at the zip root")

    return {
        "mode": "demo",
        "ok": len(errors) == 0,
        "manifest": {
            "title": manifest_info.get("title"),
            "version": f"{manifest_info.get('major_version')}.{manifest_info.get('minor_version')}.{manifest_info.get('build_version')}",
            "rsg_version": manifest_info.get("rsg_version"),
        },
        "xml_files_checked": xml_count,
        "json_files_checked": json_count,
        "locale_parity": locale_parity,
        "zip_files": file_count,
        "zip_bytes": len(zip_bytes),
        "simulated_steps": [
            "1. Discover Roku via SSDP (UDP 1900, roku:ecp) or prompt for IP",
            "2. Check port 80 (Developer Mode) or display remote key sequence",
            "3. Build zip with manifest at root (verified in memory above)",
            "4. Prompt for rokudev password via getpass (never stored on disk)",
            "5. POST zip to http://<ROKU_IP>/plugin_install with HTTP Digest auth",
            "6. Launch FreeYourTV via ECP POST http://<ROKU_IP>:8060/launch/dev",
            "7. Optional deep link test: POST http://<ROKU_IP>:8060/input?contentId=live&mediaType=live",
        ],
        "warnings": warnings,
        "errors": errors,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Safe offline dry-run / demo for FreeYourTV Roku")
    parser.add_argument("--json", action="store_true", help="Output structured JSON")
    args = parser.parse_args()

    repo_root = Path(__file__).resolve().parent.parent.parent
    report = run_demo(repo_root / "roku")

    if args.json:
        print(json.dumps(report, indent=2))
        return

    print("=== FreeYourTV Roku Demo / Dry-Run ===\n")
    print(f"Result: {'PASS' if report['ok'] else 'FAIL'}")
    print(f"App: {report['manifest']['title']} v{report['manifest']['version']} (rsg_version={report['manifest']['rsg_version']})")
    print(f"Checked: {report['xml_files_checked']} XML, {report['json_files_checked']} JSON, {report['zip_files']} zip entries ({report['zip_bytes'] // 1024} KB)")
    if report["locale_parity"]:
        print("Locale parity:", report["locale_parity"])
    print("\nSimulated install steps:")
    for step in report["simulated_steps"]:
        print(f"  {step}")
    if report["warnings"]:
        print("\nWarnings:")
        for w in report["warnings"]:
            print(f"  - {w}")
    if report["errors"]:
        print("\nErrors:")
        for e in report["errors"]:
            print(f"  - {e}")


if __name__ == "__main__":
    main()
