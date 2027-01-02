#!/usr/bin/env python3
"""
install-roku.py - Guided local installer for FreeYourTV on Roku devices.

Features:
- Automatic LAN discovery via SSDP (roku:ecp, UDP 1900) with manual IP fallback
- Guided Developer Mode instructions and automatic wait for port 80
- Secure password entry via getpass (never written to disk)
- Installs either a local roku/ folder (zipped in memory) or the latest GitHub Release zip
- Uses official Roku local APIs: HTTP Digest POST /plugin_install and ECP POST :8060/launch/dev

Zero external dependencies (Python 3 standard library only).
"""

import argparse
import getpass
import hashlib
import io
import json
import os
import re
import socket
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

SSDP_ADDR = "239.255.255.250"
SSDP_PORT = 1900
GITHUB_RELEASE_API = "https://api.github.com/repos/Bwillou1/free-your-tv/releases/latest"


def discover_roku_devices(timeout: float = 3.0) -> list[dict]:
    """Send SSDP M-SEARCH for roku:ecp and return discovered devices."""
    query = (
        "M-SEARCH * HTTP/1.1\r\n"
        f"Host: {SSDP_ADDR}:{SSDP_PORT}\r\n"
        'Man: "ssdp:discover"\r\n'
        "ST: roku:ecp\r\n"
        "MX: 2\r\n\r\n"
    ).encode("utf-8")

    found: dict[str, dict] = {}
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
            if ip in found:
                continue
            text = data.decode("utf-8", errors="ignore")
            if "roku" not in text.lower():
                continue
            name = fetch_device_name(ip)
            found[ip] = {"ip": ip, "name": name or f"Roku ({ip})"}
    except OSError:
        pass
    finally:
        sock.close()
    return list(found.values())


def fetch_device_name(ip: str) -> str:
    """Query ECP device-info for a friendly device name."""
    try:
        with urllib.request.urlopen(f"http://{ip}:8060/query/device-info", timeout=2.5) as resp:
            xml = resp.read().decode("utf-8", errors="ignore")
        for tag in ("user-device-name", "friendly-device-name", "model-name"):
            m = re.search(rf"<{tag}>([^<]+)</{tag}>", xml)
            if m and m.group(1).strip():
                return m.group(1).strip()
    except Exception:
        pass
    return ""


def is_port_open(ip: str, port: int, timeout: float = 1.5) -> bool:
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.settimeout(timeout)
    try:
        sock.connect((ip, port))
        return True
    except OSError:
        return False
    finally:
        sock.close()


def wait_for_dev_mode(ip: str) -> None:
    if is_port_open(ip, 80):
        print(f"[OK] Developer web interface is already reachable at http://{ip}")
        return
    print("\nEnable Developer Mode on your Roku remote:")
    print("  Home (3x) -> Up (2x) -> Right -> Left -> Right -> Left -> Right")
    print("Choose a developer password on the TV screen and let it reboot.")
    print(f"\nWaiting for http://{ip} (port 80) to come online... (Ctrl+C to cancel)")
    while not is_port_open(ip, 80):
        time.sleep(2.0)
    print(f"[OK] Developer mode detected at http://{ip}!")


def build_zip_from_repo(roku_dir: Path) -> bytes:
    """Zip the contents of roku/ with manifest at the archive root."""
    buf = io.BytesIO()
    include = ["manifest", "source", "components", "data", "images", "locale"]
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for entry in include:
            p = roku_dir / entry
            if p.is_file():
                zf.write(p, entry)
            elif p.is_dir():
                for root, _, files in os.walk(p):
                    for fn in files:
                        if fn == ".DS_Store" or "__MACOSX" in root:
                            continue
                        full = Path(root) / fn
                        rel = full.relative_to(roku_dir)
                        zf.write(full, str(rel))
    return buf.getvalue()


def download_latest_release_zip() -> bytes:
    """Download and SHA-256-verify the latest free-your-tv-roku-*.zip.

    The digest is taken from the same release's SHA256SUMS.txt asset.
    If that manifest or the matching entry is absent, or the digest does
    not match, installation is refused.
    """
    req = urllib.request.Request(
        GITHUB_RELEASE_API,
        headers={"Accept": "application/vnd.github+json", "User-Agent": "free-your-tv-installer"},
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        release = json.loads(resp.read().decode("utf-8"))
    zip_name = ""
    zip_url = ""
    sums_url = ""
    for asset in release.get("assets", []):
        name = asset.get("name", "")
        if name == "SHA256SUMS.txt":
            sums_url = asset.get("browser_download_url", "")
        elif name.startswith("free-your-tv-roku") and name.endswith(".zip"):
            zip_name = name
            zip_url = asset.get("browser_download_url", "")
    if not zip_url:
        raise RuntimeError("No free-your-tv-roku*.zip asset found in the latest GitHub Release.")
    if not sums_url:
        raise RuntimeError("Refusing to install: SHA256SUMS.txt is absent from the latest GitHub Release.")
    sums_req = urllib.request.Request(
        sums_url,
        headers={"Accept": "application/vnd.github+json", "User-Agent": "free-your-tv-installer"},
    )
    with urllib.request.urlopen(sums_req, timeout=15) as sresp:
        sums_text = sresp.read(1_000_000).decode("utf-8", errors="ignore")
    expected = ""
    for line in sums_text.splitlines():
        parts = line.strip().split()
        if len(parts) >= 2 and parts[1].lstrip("*") == zip_name and len(parts[0]) == 64:
            try:
                int(parts[0], 16)
            except ValueError:
                continue
            expected = parts[0].lower()
            break
    if not expected:
        raise RuntimeError(f"Refusing to install: no SHA-256 entry for {zip_name} in SHA256SUMS.txt.")
    print(f"Downloading {zip_name}...")
    with urllib.request.urlopen(zip_url, timeout=30) as aresp:
        payload = aresp.read()
    actual = hashlib.sha256(payload).hexdigest()
    if actual != expected:
        raise RuntimeError(
            f"Refusing to install: SHA-256 mismatch for {zip_name} "
            f"(expected {expected}, got {actual})."
        )
    print(f"[OK] Verified SHA-256 for {zip_name}: {actual}")
    return payload


def build_multipart(zip_bytes: bytes, filename: str = "free-your-tv-roku.zip") -> tuple[bytes, str]:
    boundary = "----FreeYourTVRokuBoundary"
    parts = [
        f"--{boundary}\r\n".encode(),
        b'Content-Disposition: form-data; name="mysubmit"\r\n\r\nInstall\r\n',
        f"--{boundary}\r\n".encode(),
        f'Content-Disposition: form-data; name="archive"; filename="{filename}"\r\n'.encode(),
        b"Content-Type: application/zip\r\n\r\n",
        zip_bytes,
        b"\r\n",
        f"--{boundary}--\r\n".encode(),
    ]
    return b"".join(parts), f"multipart/form-data; boundary={boundary}"


def install_zip_digest(ip: str, password: str, zip_bytes: bytes) -> bool:
    """POST the zip package to http://<ip>/plugin_install using HTTP Digest auth."""
    import shutil
    import subprocess
    import tempfile

    url = f"http://{ip}/plugin_install"
    html = ""

    # Prefer curl --digest: Python urllib triggers BrokenPipeError on Roku OS
    # when the server returns HTTP 401 before draining a large multipart body.
    curl_bin = shutil.which("curl")
    if curl_bin:
        tmp_zip = None
        try:
            with tempfile.NamedTemporaryFile(suffix=".zip", delete=False) as tf:
                tf.write(zip_bytes)
                tmp_zip = tf.name
            proc = subprocess.run(
                [
                    curl_bin,
                    "-sS",
                    "--max-time", "30",
                    "--digest",
                    "-u", f"rokudev:{password}",
                    "-F", "mysubmit=Install",
                    "-F", f"archive=@{tmp_zip}",
                    "-w", "\n__HTTP_CODE__:%{http_code}",
                    url,
                ],
                capture_output=True,
                text=True,
            )
            if proc.returncode != 0:
                print(f"[ERROR] Upload failed: {proc.stderr.strip()}")
                return False
            out = proc.stdout
            code = 0
            if "\n__HTTP_CODE__:" in out:
                html, code_str = out.rsplit("\n__HTTP_CODE__:", 1)
                try:
                    code = int(code_str.strip())
                except ValueError:
                    code = 0
            else:
                html = out
            if code == 401:
                print("[ERROR] Authentication failed. Check your rokudev password.")
                return False
            if code and code >= 400:
                print(f"[ERROR] HTTP {code} while installing package.")
                return False
        finally:
            if tmp_zip and os.path.exists(tmp_zip):
                try:
                    os.unlink(tmp_zip)
                except OSError:
                    pass
    else:
        body, content_type = build_multipart(zip_bytes)
        mgr = urllib.request.HTTPPasswordMgrWithDefaultRealm()
        mgr.add_password(None, f"http://{ip}/", "rokudev", password)
        handler = urllib.request.HTTPDigestAuthHandler(mgr)
        opener = urllib.request.build_opener(handler)
        req = urllib.request.Request(
            url,
            data=body,
            method="POST",
            headers={"Content-Type": content_type, "Content-Length": str(len(body))},
        )
        try:
            with opener.open(req, timeout=30) as resp:
                html = resp.read().decode("utf-8", errors="ignore")
        except urllib.error.HTTPError as e:
            if e.code == 401:
                print("[ERROR] Authentication failed. Check your rokudev password.")
            else:
                print(f"[ERROR] HTTP {e.code} while installing package.")
            return False

    if "Install Success" in html:
        print("[OK] FreeYourTV installed successfully on your Roku!")
        return True
    print("[ERROR] Roku did not report Install Success. Verify the zip package and try again.")
    return False


def launch_dev_app(ip: str) -> None:
    try:
        req = urllib.request.Request(f"http://{ip}:8060/launch/dev", method="POST")
        with urllib.request.urlopen(req, timeout=5):
            print("[OK] Launched FreeYourTV on your TV!")
    except Exception as e:
        print(f"[WARN] Could not auto-launch via ECP ({e}). You can launch it from the Roku home screen.")


def choose_device() -> str:
    print("Scanning local network for Roku devices...")
    devices = discover_roku_devices()
    if devices:
        print("\nFound Roku device(s):")
        for i, d in enumerate(devices, 1):
            print(f"  {i}. {d['name']}  ({d['ip']})")
        choice = input("\nSelect a device number (or press Enter to type an IP manually): ").strip()
        if choice.isdigit():
            idx = int(choice) - 1
            if 0 <= idx < len(devices):
                return devices[idx]["ip"]
    else:
        print("No Roku device responded to SSDP (your Wi-Fi may block multicast).")
    ip = input("Enter your Roku IP address (e.g. 192.168.1.50): ").strip()
    if not ip:
        sys.exit("Cancelled: no IP address provided.")
    return ip


def main() -> None:
    parser = argparse.ArgumentParser(description="FreeYourTV Roku Local Installer (interactive or AI-agent CLI mode)")
    parser.add_argument("--ip", help="Roku device IP address (skips SSDP discovery prompt)")
    parser.add_argument("--password-env", default="ROKU_DEV_PASSWORD", help="Env var holding the rokudev password for non-interactive use")
    parser.add_argument("--zip", dest="zip_path", help="Optional path to a prebuilt Roku .zip package")
    parser.add_argument("--no-launch", action="store_true", help="Do not auto-launch after install")
    parser.add_argument("--yes", action="store_true", help="Skip the interactive installation confirmation prompt")
    args = parser.parse_args()

    print("=== FreeYourTV Roku Local Installer ===\n")
    ip = args.ip.strip() if args.ip else choose_device()
    wait_for_dev_mode(ip)

    script_root = Path(__file__).resolve().parent.parent
    local_roku = script_root / "roku"
    if args.zip_path:
        zip_path = Path(args.zip_path)
        print(f"\nUsing zip file: {zip_path}")
        zip_bytes = zip_path.read_bytes()
    elif (local_roku / "manifest").is_file():
        print(f"\nBuilding zip from local folder: {local_roku}")
        zip_bytes = build_zip_from_repo(local_roku)
    else:
        print("\nFetching latest FreeYourTV Roku release from GitHub...")
        zip_bytes = download_latest_release_zip()

    package_sha256 = hashlib.sha256(zip_bytes).hexdigest()
    print(f"\nPackage SHA-256: {package_sha256}")
    if not args.yes:
        answer = input(f"Install this package on Roku {ip}? [y/N]: ").strip().lower()
        if answer not in ("y", "yes"):
            sys.exit("Cancelled: installation was not confirmed.")

    password = os.environ.get(args.password_env, "").strip()
    if not password:
        password = getpass.getpass("\nEnter your Roku developer (rokudev) password: ")
    if not password:
        sys.exit("Cancelled: password cannot be empty.")

    print(f"\nUploading package ({len(zip_bytes) // 1024} KB) to http://{ip}...")
    if install_zip_digest(ip, password, zip_bytes) and not args.no_launch:
        launch_dev_app(ip)


if __name__ == "__main__":
    main()
