#!/usr/bin/env python3
"""
Network and toolchain diagnostics for Samsung Tizen TV installation.

Zero external dependencies. Detects possible VPN/tunnel interfaces, checks for
`tizen` and `sdb` CLIs, discovers Samsung Smart TVs via SSDP, and probes port
8001 (info API) and port 26101 (Developer Mode SDB).
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import socket
import subprocess
import sys
import urllib.request
from typing import Any

SSDP_ADDR = "239.255.255.250"
SSDP_PORT = 1900
SSDP_QUERY = (
    "M-SEARCH * HTTP/1.1\r\n"
    f"HOST: {SSDP_ADDR}:{SSDP_PORT}\r\n"
    'MAN: "ssdp:discover"\r\n'
    "MX: 2\r\n"
    "ST: urn:samsung.com:device:RemoteControlReceiver:1\r\n"
    "\r\n"
).encode("ascii")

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


def discover_samsung_tvs(timeout: float = 2.5) -> list[dict[str, Any]]:
    devices: dict[str, dict[str, Any]] = {}
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP)
    sock.settimeout(timeout)
    try:
        sock.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 2)
        sock.sendto(SSDP_QUERY, (SSDP_ADDR, SSDP_PORT))
        while True:
            try:
                data, addr = sock.recvfrom(4096)
            except socket.timeout:
                break
            ip = addr[0]
            text = data.decode("utf-8", errors="ignore")
            if "samsung" not in text.lower() and "tizen" not in text.lower():
                continue
            devices.setdefault(ip, {"ip": ip, "ssdp_location": "", "model": "", "name": "", "sdb_port_open": False})
            for line in text.splitlines():
                if line.lower().startswith("location:"):
                    devices[ip]["ssdp_location"] = line.split(":", 1)[1].strip()
    except OSError:
        pass
    finally:
        sock.close()

    for ip, info in devices.items():
        probe_samsung_tv(ip, info)
    return list(devices.values())


def probe_samsung_tv(ip: str, info: dict[str, Any]) -> None:
    try:
        with urllib.request.urlopen(f"http://{ip}:8001/api/v2/", timeout=1.5) as resp:
            payload = json.loads(resp.read().decode("utf-8", errors="ignore"))
            dev = payload.get("device", {})
            info["name"] = dev.get("name", "")
            info["model"] = dev.get("modelName", "")
            info["os"] = dev.get("OS", "")
            info["power_state"] = dev.get("PowerState", "")
            info["developer_mode"] = dev.get("developerMode", "")
            info["developer_ip"] = dev.get("developerIP", "")
    except Exception:
        pass

    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.settimeout(1.0)
    try:
        info["sdb_port_open"] = sock.connect_ex((ip, 26101)) == 0
    except OSError:
        info["sdb_port_open"] = False
    finally:
        sock.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="Diagnose Samsung Tizen TV installation environment")
    parser.add_argument("--ip", help="Optional Samsung TV IP to probe directly")
    parser.add_argument("--json", action="store_true", help="Output JSON report")
    args = parser.parse_args()

    vpn_ifaces = detect_vpn_interfaces()
    tizen_cli = shutil.which("tizen")
    sdb_cli = shutil.which("sdb")
    devices = discover_samsung_tvs()

    if args.ip and not any(d["ip"] == args.ip for d in devices):
        manual: dict[str, Any] = {"ip": args.ip, "ssdp_location": "", "model": "", "name": "", "sdb_port_open": False}
        probe_samsung_tv(args.ip, manual)
        devices.append(manual)

    recommendations: list[str] = []
    if not tizen_cli or not sdb_cli:
        recommendations.append("Install Tizen Studio with TV Extensions to get `tizen` and `sdb` CLIs for signing and sideloading.")
    if vpn_ifaces:
        recommendations.append("VPN or tunnel interfaces detected. If discovery fails, temporarily disconnect your VPN or pass --ip <TV_IP>.")
    if not devices:
        recommendations.append("No Samsung TV found on LAN. Verify the TV is powered on, on the same Wi-Fi/LAN, or run scripts/tizen/demo.py offline.")
    else:
        for dev in devices:
            if not dev.get("sdb_port_open"):
                recommendations.append(
                    f"TV {dev['ip']}: port 26101 closed. On the TV, open Apps -> type 12345 -> enable Developer Mode -> enter your PC IP -> reboot TV."
                )

    report = {
        "platform": "samsung-tizen",
        "toolchain": {
            "tizen_cli": tizen_cli or None,
            "sdb_cli": sdb_cli or None,
            "ready_to_install": bool(tizen_cli and sdb_cli),
        },
        "vpn_interfaces": vpn_ifaces,
        "devices": devices,
        "recommendations": recommendations,
    }

    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print("Samsung Tizen TV Diagnostics")
        print(f"  tizen CLI:      {tizen_cli or 'MISSING'}")
        print(f"  sdb CLI:        {sdb_cli or 'MISSING'}")
        print(f"  VPN interfaces: {', '.join(vpn_ifaces) if vpn_ifaces else 'none'}")
        print(f"  TVs found:      {len(devices)}")
        for dev in devices:
            print(
                f"    - {dev['ip']} ({dev.get('name') or 'Unknown'} / {dev.get('model') or 'Unknown'}) "
                f"sdb:26101={'OPEN' if dev.get('sdb_port_open') else 'CLOSED'}"
            )
        if recommendations:
            print("Recommendations:")
            for rec in recommendations:
                print(f"  - {rec}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
