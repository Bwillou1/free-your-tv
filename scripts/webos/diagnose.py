#!/usr/bin/env python3
"""
Local LG webOS TV diagnostics and LAN discovery for FreeYourTV.
Checks @webos-tools/cli (`ares-package`, `ares-install`, `ares-launch`),
active VPN interfaces, and probes the local /24 subnet for LG webOS TVs
(ports 3000/3001 SSAP and 9922 Developer Mode SSH).
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import os
import re
import shutil
import socket
import subprocess
import sys


def get_lan_ip() -> str:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        return s.getsockname()[0]
    except OSError:
        return ""
    finally:
        s.close()


def detect_vpns() -> list[str]:
    try:
        out = subprocess.check_output(["ifconfig"], text=True, stderr=subprocess.DEVNULL)
        return sorted(set(re.findall(r"^(utun\d+|tun\d+|wg\d+):", out, re.MULTILINE)))
    except Exception:
        return []


def is_port_open(ip: str, port: int, timeout: float = 0.45) -> bool:
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.settimeout(timeout)
    try:
        s.connect((ip, port))
        return True
    except OSError:
        return False
    finally:
        s.close()


def probe_ip(ip: str) -> dict | None:
    ssap = is_port_open(ip, 3000) or is_port_open(ip, 3001)
    ssh = is_port_open(ip, 9922)
    if not (ssap or ssh):
        return None
    return {
        "ip": ip,
        "ssap_open": ssap,
        "dev_mode_open": ssh,
        "ready_to_install": ssh,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Diagnose LG webOS TVs on LAN")
    parser.add_argument("--ip", help="Probe a specific LG TV IP directly")
    parser.add_argument("--json", action="store_true", help="Output JSON")
    args = parser.parse_args()

    ares_pkg = shutil.which("ares-package")
    ares_inst = shutil.which("ares-install")
    ares_launch = shutil.which("ares-launch")
    vpns = detect_vpns()

    devices = []
    if args.ip:
        hit = probe_ip(args.ip)
        if hit:
            devices.append(hit)
    else:
        lan_ip = get_lan_ip()
        if lan_ip and "." in lan_ip:
            prefix = ".".join(lan_ip.split(".")[:3])
            ips = [f"{prefix}.{i}" for i in range(1, 255) if f"{prefix}.{i}" != lan_ip]
            with concurrent.futures.ThreadPoolExecutor(max_workers=64) as ex:
                for res in ex.map(probe_ip, ips):
                    if res:
                        devices.append(res)

    report = {
        "platform": "lg-webos",
        "toolchain": {
            "ares_package": ares_pkg,
            "ares_install": ares_inst,
            "ares_launch": ares_launch,
            "ready": bool(ares_pkg and ares_inst and ares_launch),
        },
        "vpn_interfaces": vpns,
        "devices": devices,
    }
    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print("LG webOS Toolchain:", "OK" if report["toolchain"]["ready"] else "Missing (@webos-tools/cli)")
        print("Discovered LG TVs:", len(devices))
        for d in devices:
            print(f"  - {d['ip']} (Dev Mode 9922: {d['dev_mode_open']}, SSAP: {d['ssap_open']})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
