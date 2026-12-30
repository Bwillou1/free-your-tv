# FreeYourTV for Android TV, Google TV, and Fire TV

Self-contained native Android TV APK built with `android` CLI and `WebViewAssetLoader`. Serves the compiled FreeYourTV web app locally from `https://appassets.androidplatform.net/assets/www/index.html` for instant boot, zero `file://` CORS issues, full HLS / IndexedDB / Cache API / Web Worker support, hardware acceleration, Leanback TV banner, and full remote D-Pad/media key mapping.

## Install on Android TV with an AI Agent

Copy and paste this one-line prompt into your AI coding assistant (Claude Code, Cursor, Antigravity, Windsurf, etc.):

```text
Go read https://github.com/Bwillou1/free-your-tv/blob/main/scripts/android/AI_INSTALL_PROMPT.md and follow all instructions to download and install free-your-tv on my Android TV / Google TV / Fire TV device.
```

## Manual Install (No AI, No Terminal)

1. Download the latest `free-your-tv-android-tv-*.apk` from [GitHub Releases](https://github.com/Bwillou1/free-your-tv/releases/latest).
2. On your Android TV / Google TV / Fire TV, enable **Install unknown apps** for your file manager or browser (in Settings -> Security & Restrictions / Developer Options).
3. Transfer or open the `.apk` using any of these methods:
   - **Downloader app** (enter the GitHub Release APK URL directly on the TV),
   - **Send Files to TV** app from your phone/computer,
   - **USB flash drive** plugged into the TV + any file manager app.
4. Open the `.apk` to install and launch **FreeYourTV** from your app drawer.

## Build Locally with `android` CLI

```bash
# Install Android 35 SDK and build tools if missing
android sdk install platforms/android-35 build-tools/35.0.0

# Build web app + bundle into APK
python3 scripts/android/build-apk.py --build-web
```

Output: `dist-android/FreeYourTV.apk`

## Validate Offline

```bash
python3 scripts/android/demo.py
python3 scripts/android/diagnose.py --json
```

## Install and Launch

```bash
adb connect <TV_IP>:5555
android install --apks=dist-android/FreeYourTV.apk --device=<TV_IP>:5555
adb -s <TV_IP>:5555 shell am start -n io.github.bwillou1.freeyourtv/.MainActivity
```

## Remote Control Mapping

- `Back` -> `Escape`
- `Media Play/Pause` -> `MediaPlayPause`
- `Rewind` / `Fast Forward` -> `-10s` / `+10s`
- `Channel Up` / `Channel Down` -> previous / next channel
- D-Pad arrows + `OK` -> native navigation and selection
