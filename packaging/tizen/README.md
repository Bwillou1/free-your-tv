# FreeYourTV for Samsung Smart TV (Tizen)

Self-contained native Tizen TV web package (`.wgt`) built from the shared FreeYourTV app. It runs locally inside the Samsung Tizen TV runtime with no browser redirect, full `tizen.tvinputdevice` remote control support, localized startup fallback (`en`, `fr`, `es`, `de`), and zero hardcoded stream URLs.

## Official Samsung References

- Design Guidelines: https://developer.samsung.com/smarttv/design
- Create App Guide: https://developer.samsung.com/tizen/get-started/create-app.html

## Package Layout

- `config.xml`: Tizen TV manifest (`tv-samsung` profile, 1080p, `tv.inputdevice`, `internet`, `network.public`, `application.launch`, `hwkey-event="enable"`).
- `icon.png`: 512x512 app icon for the Samsung Smart Hub launcher.
- `index.html`: Local boot shell with 4-language offline detection and retry button.
- `js/tizen-platform.js`: Safe Tizen runtime, device info, network, and locale detection (ES5).
- `js/tizen-keys.js`: Native remote control bridge (`registerKeyBatch`, Return `10009`, Exit `10182`, media transport, channel, and numeric keys).

## Build the Self-Contained `.wgt`

From the repository root:

```bash
# Build dist/ (if needed) and bundle everything into packaging/tizen/FreeYourTV.wgt
python3 scripts/tizen/package-wgt.py --build
```

The packager:
1. Runs `npm run build` (when `--build` is passed or `dist/` is missing).
2. Copies `packaging/tizen/` assets and `dist/` (under `app/`).
3. Injects the native Tizen remote control scripts into `app/index.html`.
4. Verifies `config.xml` XML structure, package ID length, required privileges, and absence of hardcoded video stream URLs.
5. Writes `dist-tizen/FreeYourTV.wgt` (unsigned widget archive ready to sign and install via Tizen CLI).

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

1. Open **Apps** on the Samsung TV.
2. Enter `12345` on the remote control to open the **Developer Mode** dialog.
3. Turn **Developer mode** ON, enter your computer's local IP address, and restart the TV.
4. On your computer (with Tizen Studio / TV Extension installed):

```bash
# Sign the widget using your Samsung Certificate Manager profile
tizen package -t wgt -s <YOUR_PROFILE_NAME> -- dist-tizen/unsigned

# Connect to the TV and install
sdb connect <TV_IP>:26101
tizen install -n FreeYourTV.wgt -t <TV_DEVICE_NAME>
```

## AI Agent Prompt

See [`scripts/tizen/AI_INSTALL_PROMPT.md`](../../scripts/tizen/AI_INSTALL_PROMPT.md) for a copy-paste prompt that guides AI agents through diagnostics, error handling (VPN, TV off, missing Tizen CLI), and offline validation.
