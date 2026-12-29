#!/usr/bin/env python3
"""
diagnose.py - Pre-flight Roku environment diagnostics for humans and AI agents.

Checks:
- Active VPN/tunnel interfaces (common cause of SSDP & LAN discovery failure)
- SSDP discovery for Roku devices on UDP 1900
- Optional target IP checks: port 80 (Dev Mode), port 8060 (ECP / power), port 8085 (debug logs)
- Local roku/ package validity (manifest, XML well-formedness, zero hardcoded stream URLs)

Zero external dependencies (Python 3 standard library only).
"""

import argparse
import json
import re
import socket
import subprocess
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

SSDP_ADDR = "239.255.255.250"
SSDP_PORT = 1900
VPN_IFACE_RE = re.compile(r"^(utun|tun|tap|ppp|wg|tailscale|nordlynx|proton|mullvad)\d*", re.I)


def detect_vpn_interfaces() -> list[str]:
    """Best-effort detection of active VPN/tunnel network interfaces."""
    found = set()
    try:
        if sys.platform == "darwin" or sys.platform.startswith("linux"):
            out = subprocess.check_output(["ifconfig"], stderr=subprocess.DEVNULL, text=True, timeout=3)
            for line in out.splitlines():
                m = re.match(r"^([a-zA-Z0-9_.-]+):", line)
                if m and VPN_IFACE_RE.match(m.group(1)):
                    name = m.group(1)
                    if not name.startswith("utun0") and not name.startswith("utun1"):
                        found.add(name)
        elif sys.platform == "win32":
            out = subprocess.check_output(["ipconfig"], stderr=subprocess.DEVNULL, text=True, timeout=3)
            for line in out.splitlines():
                if any(k in line.lower() for k in ("wireguard", "openvpn", "nordlynx", "tailscale", "tap-windows", "vpn")):
                    found.add(line.strip())
    except Exception:
        pass
    return sorted(found)


def discover_roku(timeout: float = 2.5) -> list[dict]:
    query = (
        "M-SEARCH * HTTP/1.1\r\n"
        f"Host: {SSDP_ADDR}:{SSDP_PORT}\r\n"
        'Man: "ssdp:discover"\r\n'
        "ST: roku:ecp\r\n"
        "MX: 2\r\n\r\n"
    ).encode("utf-8")
    devices = {}
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP)
    sock.settimeout(0.5)
    try:
        sock.sendto(query, (SSDP_ADDR, SSDP_PORT))
        deadline = time.time() + timeout
        while time.time() < deadline:
            try:
                data, addr = sock.recvfrom(4096)
            except socket.timeout:
                continue
            ip = addr[0]
            if ip in devices:
                continue
            if "roku" in data.decode("utf-8", errors="ignore").lower():
                devices[ip] = {"ip": ip, "info": fetch_ecp_info(ip)}
    except OSError:
        pass
    finally:
        sock.close()
    return list(devices.values())


def check_port(ip: str, port: int, timeout: float = 1.5) -> bool:
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.settimeout(timeout)
    try:
        sock.connect((ip, port))
        return True
    except OSError:
        return False
    finally:
        sock.close()


def fetch_ecp_info(ip: str) -> dict:
    info = {}
    try:
        with urllib.request.urlopen(f"http://{ip}:8060/query/device-info", timeout=2.5) as resp:
            xml = resp.read().decode("utf-8", errors="ignore")
        for tag in ("friendly-device-name", "model-name", "software-version", "power-mode", "country", "language"):
            m = re.search(rf"<{tag}>([^<]+)</{tag}>", xml)
            if m:
                info[tag] = m.group(1).strip()
    except Exception:
        pass
    return info


def check_local_package(roku_dir: Path) -> dict:
    result = {"exists": roku_dir.is_dir(), "manifest_ok": False, "xml_errors": [], "hardcoded_streams": []}
    if not roku_dir.is_dir():
        return result
    manifest = roku_dir / "manifest"
    if manifest.is_file():
        text = manifest.read_text(encoding="utf-8", errors="ignore")
        result["manifest_ok"] = ("title=" in text and "rsg_version=" in text)
    for xml_file in sorted(roku_dir.rglob("*.xml")):
        try:
            ET.parse(xml_file)
        except Exception as exc:
            result["xml_errors"].append(f"{xml_file.name}: {exc}")
    stream_re = re.compile(r"https?://[^\"'\s]+\.(m3u8?|mp4|ts|mkv)", re.I)
    for src in sorted(roku_dir.rglob("*.brs")):
        for idx, line in enumerate(src.read_text(encoding="utf-8", errors="ignore").splitlines(), 1):
            if stream_re.search(line):
                result["hardcoded_streams"].append(f"{src.name}:{idx}")
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description="Pre-flight diagnostics for FreeYourTV Roku install")
    parser.add_argument("--ip", help="Optional Roku IP address to test directly")
    parser.add_argument("--json", action="store_true", help="Output structured JSON for AI agents")
    args = parser.parse_args()

    repo_root = Path(__file__).resolve().parent.parent.parent
    roku_dir = repo_root / "roku"

    vpn_ifaces = detect_vpn_interfaces()
    devices = discover_roku()
    pkg = check_local_package(roku_dir)
    codes = []
    target_status = None

    if vpn_ifaces:
        codes.append("VPN_OR_TUNNEL_DETECTED")
    if not devices and not args.ip:
        codes.append("NO_SSDP_DEVICES")
    if not pkg["manifest_ok"] or pkg["xml_errors"] or pkg["hardcoded_streams"]:
        codes.append("PACKAGE_ISSUE")

    if args.ip:
        ecp_open = check_port(args.ip, 8060)
        dev_open = check_port(args.ip, 80)
        dbg_open = check_port(args.ip, 8085)
        info = fetch_ecp_info(args.ip) if ecp_open else {}
        target_status = {
            "ip": args.ip,
            "ecp_port_8060": ecp_open,
            "dev_port_80": dev_open,
            "debug_port_8085": dbg_open,
            "device_info": info,
        }
        if not ecp_open and not dev_open:
            codes.append("TV_UNREACHABLE")
        elif ecp_open and not dev_open:
            codes.append("DEV_MODE_OFF")
        if info.get("power-mode") and info["power-mode"].lower() != "poweron":
            codes.append("TV_STANDBY")

    if not codes:
        codes.append("OK")

    report = {
        "codes": codes,
        "vpn_interfaces": vpn_ifaces,
        "ssdp_devices": devices,
        "target": target_status,
        "package": pkg,
    }

    if args.json:
        print(json.dumps(report, indent=2))
        return

    print("=== FreeYourTV Roku Diagnostics ===")
    print("Status codes:", ", ".join(codes))
    if vpn_ifaces:
        print(f"[WARN] Possible VPN/tunnel interface(s): {', '.join(vpn_ifaces)}")
        print("       VPNs often block SSDP discovery and LAN access to 192.168.x.x.")
    if devices:
        print(f"[OK] Found {len(devices)} Roku device(s) via SSDP:")
        for d in devices:
            name = d["info"].get("friendly-device-name", "Roku")
            print(f"     - {name} ({d['ip']})")
    elif not args.ip:
        print("[WARN] No Roku device found via SSDP. Try --ip <ROKU_IP> or run scripts/roku/demo.py.")
    if target_status:
        print(f"Target {args.ip}: port80(dev)={target_status['dev_port_80']} "
              f"port8060(ecp)={target_status['ecp_port_8060']} "
              f"port8085(logs)={target_status['debug_port_8085']}")
        if target_status["device_info"]:
            print("  Info:", target_status["device_info"])
    print(f"Local package: manifest_ok={pkg['manifest_ok']} "
          f"xml_errors={len(pkg['xml_errors'])} hardcoded_streams={len(pkg['hardcoded_streams'])}")


if __name__ == "__main__":
    main()
