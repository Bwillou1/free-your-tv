# FreeYourTV for Samsung Smart TV (Tizen)

Self-contained native Tizen TV web package (`.wgt`) built from the shared FreeYourTV app. It runs locally inside the Samsung Tizen TV runtime with no browser redirect, full `tizen.tvinputdevice` remote control support, 20-row virtualized TV Guide, ARM32-friendly UI (no GPU backdrop blur), native Pause/Seek playback controls, and zero hardcoded stream URLs.

## Official Samsung References

- Design Guidelines: https://developer.samsung.com/smarttv/design
- Create App Guide: https://developer.samsung.com/tizen/get-started/create-app.html

## Install on Samsung Tizen TV with an AI Agent

Copy and paste this one-line prompt into your AI coding assistant (Claude Code, Cursor, Windsurf, etc.):

```text
Go read https://github.com/Bwillou1/free-your-tv/blob/main/scripts/tizen/AI_INSTALL_PROMPT.md and follow all instructions to diagnose, sign, and install free-your-tv on my Samsung Smart TV (Tizen).
```

## Manual Install (No AI, No Terminal)

- **Easiest (zero setup):** Open `https://bwillou1.github.io/free-your-tv/app/` directly in the **Samsung Internet** browser on your TV and bookmark it.
- **Native `.wgt` via GUI (no terminal):** Samsung requires signing `.wgt` packages with your TV's DUID. Download the latest `.wgt` from [GitHub Releases](https://github.com/Bwillou1/free-your-tv/releases/latest), enable **Developer Mode** on the TV (`Apps` -> `123` -> `12345` -> Host PC IP -> reboot), then use the **Tizen Studio Device Manager & Certificate Manager** GUI to create a Samsung TV certificate and install the `.wgt`.

## Distribution Note

Like the Roku version, FreeYourTV for Samsung Tizen is distributed as open source via GitHub Releases (`.wgt` unsigned package) rather than the public Samsung Seller Office store. Users can also open the web/PWA version directly in Samsung Internet without installing Tizen Studio.

## Package Layout

- `config.xml`: Tizen TV manifest (`tv-samsung` profile, 1080p, `tv.inputdevice`, `internet`, `network.public`, `application.launch`, `hwkey-event="enable"`).
- `icon.png`: 512x512 app icon for the Samsung Smart Hub launcher.
- `js/tizen-platform.js`: Safe Tizen runtime, device info, network, and locale detection (ES5).
- `js/tizen-keys.js`: Native remote control bridge (`registerKeyBatch`, Return `10009`, Exit `10182`, media transport, channel, and numeric keys) and `platform-tizen` CSS class toggle.

## Build the Self-Contained `.wgt`

From the repository root:

```bash
python3 scripts/tizen/package-wgt.py --build
```

The packager:
1. Runs `npm run build` (when `--build` is passed or `dist/` is missing).
2. Copies the compiled web app directly to the `.wgt` root (no redirect wrapper) along with `config.xml`, `icon.png`, and `js/tizen-*.js`.
3. Strips `crossorigin` attributes on local `file://` asset tags and removes the `antiClickjack` hidden body fallback for Tizen WebView compatibility.
4. Verifies `config.xml` XML structure, 10-char package ID, required privileges, and zero hardcoded video stream URLs.
5. Writes `dist-tizen/FreeYourTV.wgt` (unsigned widget archive ready to sign with your own Samsung certificate profile).

## Validate Offline (Demo Mode)

No Samsung TV or Tizen Studio required:

```bash
python3 scripts/tizen/demo.py
```

## Diagnose Network and Samsung TVs

```bash
# Human-readable report
python3 scripts/tizen/diagnose.py

# Machine-readable JSON report for AI agents
python3 scripts/tizen/diagnose.py --json
```

Detects possible VPN/tunnel interfaces, checks for `tizen` and `sdb` CLIs, discovers Samsung Smart TVs on the LAN via SSDP, and probes port `8001` (Samsung TV info REST API) and port `26101` (Developer Mode SDB port).

## Sideload on a Samsung Smart TV

1. Open **Apps** on the Samsung TV (on 2023+ Tizen 7-9 models: Home -> Left sidebar -> Apps).
2. Enter `12345` using the remote (or the **`123`** virtual number pad / **SmartThings** phone app).
3. Turn **Developer mode** ON, enter your computer's local IP address, and restart the TV (hold Power 3 seconds).
4. Create an official Samsung TV certificate profile in **Certificate Manager** (`Samsung` -> `TV` -> `Create a new author certificate` -> `Distributor Certificate` `Public` with your TV's DUID).
5. On your computer (with Tizen Studio + TV Extensions installed):

```bash
# Sign the widget using your Samsung Certificate Manager profile
tizen package -t wgt -s <YOUR_PROFILE_NAME> -o /abs/path/to/signed -- /abs/path/to/dist-tizen/unsigned

# Connect to the TV, install, and launch
sdb connect <TV_IP>:26101
sdb -s <TV_IP>:26101 shell 0 was_kill FreeyourTV.app
tizen install -n /abs/path/to/signed/FreeYourTV.wgt -t <TV_DEVICE_NAME>
tizen run -p FreeyourTV.app -t <TV_DEVICE_NAME>
```

Never commit Samsung author/distributor certificates, passwords, DUIDs, or local TV IPs to Git.

## Verified Hardware

- **Samsung Q60C 43" QLED (`QN43Q60CAFXZC`, Tizen 9.0, `armv7`)**: sideloaded, launched, live HLS playback verified, 20-row virtualized TV Guide, Pause/Seek controls, and native D-Pad navigation verified.
