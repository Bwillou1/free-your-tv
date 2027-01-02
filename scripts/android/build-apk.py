#!/usr/bin/env python3
"""
Build a self-contained Android TV / Google TV / Fire TV APK for FreeYourTV.

Copies the compiled Vite app (dist/) into packaging/android-tv/app/src/main/assets/www/,
verifies zero hardcoded video stream URLs, runs Gradle with OpenJDK 17, and outputs
dist-android/FreeYourTV.apk.

Release signing: set RELEASE_STORE_FILE, RELEASE_STORE_PASSWORD, RELEASE_KEY_ALIAS and
RELEASE_KEY_PASSWORD (or pass the matching -Prelease* Gradle properties) to build the
signed release APK. Without them this script falls back to a clearly labelled local
debug build only; CI release tags always require the signing secrets and build
assembleRelease.
"""

from __future__ import annotations

import argparse
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ANDROID_DIR = ROOT / "packaging" / "android-tv"
DIST_SRC = ROOT / "dist"
ASSETS_WWW = ANDROID_DIR / "app" / "src" / "main" / "assets" / "www"
OUT_DIR = ROOT / "dist-android"
APK_OUT = OUT_DIR / "FreeYourTV.apk"

STREAM_URL_RE = re.compile(r"https?://[^\s\"'<>]+\.(?:m3u8|m3u|mpd|ts)(?:\?[^\s\"'<>]*)?", re.IGNORECASE)


def find_java17() -> str | None:
    candidates = [
        "/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home",
        "/usr/lib/jvm/java-17-openjdk-amd64",
        "/usr/lib/jvm/java-17-openjdk-arm64",
        os.environ.get("JAVA_HOME", ""),
    ]
    for path in candidates:
        if path and Path(path).is_dir() and (Path(path) / "bin" / "java").is_file():
            return path
    return None


def find_android_sdk() -> str | None:
    candidates = [
        os.environ.get("ANDROID_HOME", ""),
        os.environ.get("ANDROID_SDK_ROOT", ""),
        str(Path.home() / "Library" / "Android" / "sdk"),
        str(Path.home() / "Android" / "Sdk"),
    ]
    for path in candidates:
        if path and Path(path).is_dir():
            return path
    return None


from urllib.parse import urlparse


def _is_example_host(raw_url: str) -> bool:
    host = (urlparse(raw_url).hostname or "").lower()
    return host in {"example.org", "www.example.org", "example.com", "www.example.com"}


def check_no_hardcoded_streams(folder: Path) -> list[str]:
    hits: list[str] = []
    for path in folder.rglob("*"):
        if not path.is_file() or path.suffix.lower() not in {".html", ".js", ".css", ".json", ".xml", ".kt"}:
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        for match in STREAM_URL_RE.findall(text):
            if _is_example_host(match):
                continue
            hits.append(f"{path.relative_to(ROOT)}: {match}")
    return hits


def main() -> int:
    parser = argparse.ArgumentParser(description="Build self-contained FreeYourTV Android TV APK")
    parser.add_argument("--build-web", action="store_true", help="Run npm run build before bundling")
    parser.add_argument("--release", action="store_true", help="Require release signing env vars and build assembleRelease")
    args = parser.parse_args()

    if args.build_web or not (DIST_SRC / "index.html").is_file():
        print("Running npm run build...")
        subprocess.run(["npm", "run", "build"], cwd=ROOT, check=True)

    gradle_bin = shutil.which("gradle")
    if not gradle_bin:
        print("ERROR: gradle CLI not found. Install Gradle or use Android Studio.", file=sys.stderr)
        return 1

    java_home = find_java17()
    android_sdk = find_android_sdk()
    if not java_home:
        print("ERROR: OpenJDK 17 not found.", file=sys.stderr)
        return 1
    if not android_sdk:
        print("ERROR: Android SDK not found. Run: android sdk install platforms/android-35 build-tools/35.0.0", file=sys.stderr)
        return 1

    # Sync compiled web bundle into assets/www/
    if ASSETS_WWW.exists():
        shutil.rmtree(ASSETS_WWW)
    ASSETS_WWW.mkdir(parents=True, exist_ok=True)
    shutil.copytree(DIST_SRC, ASSETS_WWW, dirs_exist_ok=True)

    hits = check_no_hardcoded_streams(ASSETS_WWW)
    if hits:
        print("ERROR: Hardcoded stream URLs detected:", file=sys.stderr)
        for h in hits[:10]:
            print(f"  - {h}", file=sys.stderr)
        return 2

    env = os.environ.copy()
    env["JAVA_HOME"] = java_home
    env["ANDROID_HOME"] = android_sdk
    env["ANDROID_SDK_ROOT"] = android_sdk
    env["PATH"] = f"{java_home}/bin:{android_sdk}/platform-tools:{env.get('PATH', '')}"

    signing_keys = ["RELEASE_STORE_FILE", "RELEASE_STORE_PASSWORD", "RELEASE_KEY_ALIAS", "RELEASE_KEY_PASSWORD"]
    has_signing = all(env.get(name) for name in signing_keys)
    if args.release and not has_signing:
        print("ERROR: --release requires RELEASE_STORE_FILE, RELEASE_STORE_PASSWORD, RELEASE_KEY_ALIAS and RELEASE_KEY_PASSWORD.", file=sys.stderr)
        return 1
    if has_signing:
        gradle_task = "assembleRelease"
        built_apk = ANDROID_DIR / "app" / "build" / "outputs" / "apk" / "release" / "app-release.apk"
        print(f"Building signed release APK with JAVA_HOME={java_home} ANDROID_HOME={android_sdk}...")
    else:
        gradle_task = "assembleDebug"
        built_apk = ANDROID_DIR / "app" / "build" / "outputs" / "apk" / "debug" / "app-debug.apk"
        print(f"Building local debug APK (fallback only; release CI builds signed assembleRelease) with JAVA_HOME={java_home} ANDROID_HOME={android_sdk}...")
    subprocess.run([gradle_bin, gradle_task, "--no-daemon"], cwd=ANDROID_DIR, env=env, check=True)
    if not built_apk.is_file():
        print(f"ERROR: Expected APK not found at {built_apk}", file=sys.stderr)
        return 1

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copy2(built_apk, APK_OUT)
    size_mb = APK_OUT.stat().st_size / (1024 * 1024)
    print(f"PASS: Built {APK_OUT} ({size_mb:.2f} MB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
