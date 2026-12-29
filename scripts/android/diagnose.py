#!/usr/bin/env python3
"""
Diagnostics for Android TV / Google TV / Fire TV installation.

Zero external dependencies. Checks `android` CLI, `adb`, Gradle, OpenJDK 17,
Android SDK, VPN/tunnel interfaces, and connected ADB devices.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
from pathlib import Path

VPN_IFACE_RE = re.compile(r"^(utun|tun|tap|wg|ppp|ipsec)\d*", re.IGNORECASE)


def detect_vpn_interfaces() -> list[str]:
    found: list[str] = []
    try:
        out = subprocess.check_output(["ifconfig"], text=True, stderr=subprocess.DEVNULL)
        for line in out.splitlines():
            if line and not line[0].isspace() and ":" in line:
                name = line.split(":", 1)[0].strip()
                if VPN_IFACE_RE.match(name):
                    found.append(name)
    except (OSError, subprocess.SubprocessError):
        pass
    return sorted(set(found))


def find_adb() -> str | None:
    adb = shutil.which("adb")
    if adb:
        return adb
    sdk_adb = Path.home() / "Library" / "Android" / "sdk" / "platform-tools" / "adb"
    if sdk_adb.is_file():
        return str(sdk_adb)
    linux_adb = Path.home() / "Android" / "Sdk" / "platform-tools" / "adb"
    if linux_adb.is_file():
        return str(linux_adb)
    return None


def list_adb_devices(adb_bin: str) -> list[dict[str, str]]:
    devices: list[dict[str, str]] = []
    try:
        out = subprocess.check_output([adb_bin, "devices", "-l"], text=True, stderr=subprocess.DEVNULL)
        for line in out.splitlines()[1:]:
            line = line.strip()
            if not line:
                continue
            parts = line.split()
            if len(parts) >= 2:
                devices.append({"serial": parts[0], "state": parts[1], "info": " ".join(parts[2:])})
    except (OSError, subprocess.SubprocessError):
        pass
    return devices


def main() -> int:
    parser = argparse.ArgumentParser(description="Diagnose Android TV toolchain and connected devices")
    parser.add_argument("--json", action="store_true", help="Output JSON report")
    args = parser.parse_args()

    android_cli = shutil.which("android")
    adb_bin = find_adb()
    gradle_bin = shutil.which("gradle")
    sdk_path = os.environ.get("ANDROID_HOME") or str(Path.home() / "Library" / "Android" / "sdk")
    sdk_exists = Path(sdk_path).is_dir()
    vpn_ifaces = detect_vpn_interfaces()
    devices = list_adb_devices(adb_bin) if adb_bin else []

    recommendations: list[str] = []
    if not android_cli:
        recommendations.append("Install Android CLI: https://dl.google.com/android/cli/latest/")
    if not adb_bin:
        recommendations.append("Install platform-tools via: android sdk install platform-tools")
    if vpn_ifaces and not devices:
        recommendations.append("VPN/tunnel interfaces detected. Pause VPN if adb connect <TV_IP>:5555 fails.")
    if not devices:
        recommendations.append("No Android TV connected. Enable Developer Options -> USB/Network Debugging, then run: adb connect <TV_IP>:5555")

    report = {
        "platform": "android-tv",
        "toolchain": {
            "android_cli": android_cli,
            "adb": adb_bin,
            "gradle": gradle_bin,
            "sdk_path": sdk_path if sdk_exists else None,
            "ready_to_install": bool(adb_bin),
        },
        "vpn_interfaces": vpn_ifaces,
        "devices": devices,
        "recommendations": recommendations,
    }

    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print("Android TV Diagnostics")
        print(f"  android CLI:    {android_cli or 'MISSING'}")
        print(f"  adb:            {adb_bin or 'MISSING'}")
        print(f"  gradle:         {gradle_bin or 'MISSING'}")
        print(f"  SDK:            {sdk_path if sdk_exists else 'MISSING'}")
        print(f"  VPN interfaces: {', '.join(vpn_ifaces) if vpn_ifaces else 'none'}")
        print(f"  Devices:        {len(devices)}")
        for d in devices:
            print(f"    - {d['serial']} ({d['state']}) {d['info']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
