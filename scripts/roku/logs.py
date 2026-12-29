#!/usr/bin/env python3
"""
logs.py - Read Roku BrightScript debug console logs (port 8085).

Outputs raw text or structured JSON with compile errors, runtime errors,
and official Roku beacons (AppLaunchComplete, VODStartComplete).

Zero external dependencies (Python 3 standard library only).
"""

import argparse
import json
import re
import socket
import sys
import time


def read_logs(ip: str, port: int = 8085, seconds: float = 4.0) -> str:
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.settimeout(min(seconds, 3.0))
    chunks = []
    try:
        sock.connect((ip, port))
        deadline = time.time() + seconds
        while time.time() < deadline:
            try:
                data = sock.recv(8192)
                if not data:
                    break
                chunks.append(data)
            except socket.timeout:
                break
    finally:
        sock.close()
    return b"".join(chunks).decode("utf-8", errors="replace")


def parse_logs(raw: str) -> dict:
    lines = [l.rstrip("\r") for l in raw.splitlines()]
    compile_errors = [l for l in lines if "compile error" in l.lower() or "compilation failed" in l.lower()]
    runtime_errors = [l for l in lines if "runtime error" in l.lower() or "brightscript micro debugger" in l.lower()]
    beacons = [l for l in lines if "[beacon.signal]" in l]
    return {
        "total_lines": len(lines),
        "compile_errors": compile_errors,
        "runtime_errors": runtime_errors,
        "beacons": beacons,
        "tail": lines[-30:],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Read Roku port 8085 debug logs")
    parser.add_argument("--ip", required=True, help="Roku device IP address")
    parser.add_argument("--port", type=int, default=8085, help="Debug console port (default: 8085)")
    parser.add_argument("--seconds", type=float, default=4.0, help="Seconds to collect logs (default: 4)")
    parser.add_argument("--json", action="store_true", help="Output structured JSON for AI agents")
    args = parser.parse_args()

    try:
        raw = read_logs(args.ip, args.port, args.seconds)
    except OSError as exc:
        err = {"error": f"Could not connect to {args.ip}:{args.port} ({exc})"}
        print(json.dumps(err) if args.json else f"[ERROR] {err['error']}")
        sys.exit(1)

    parsed = parse_logs(raw)
    if args.json:
        print(json.dumps(parsed, indent=2))
        return

    print(f"=== Roku Debug Logs ({args.ip}:{args.port}) ===")
    print(f"Lines: {parsed['total_lines']} | Compile errors: {len(parsed['compile_errors'])} | Runtime errors: {len(parsed['runtime_errors'])}")
    if parsed["compile_errors"]:
        print("\n[Compile Errors]")
        for l in parsed["compile_errors"]:
            print(" ", l)
    if parsed["runtime_errors"]:
        print("\n[Runtime Errors]")
        for l in parsed["runtime_errors"]:
            print(" ", l)
    if parsed["beacons"]:
        print("\n[Beacons]")
        for l in parsed["beacons"][-10:]:
            print(" ", l)
    if not parsed["compile_errors"] and not parsed["runtime_errors"] and not parsed["beacons"]:
        print("\n[Tail]")
        for l in parsed["tail"]:
            print(" ", l)


if __name__ == "__main__":
    main()
