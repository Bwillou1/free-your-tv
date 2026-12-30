# free-your-tv for Roku (SceneGraph / BrightScript)

Native Roku TV app for **free-your-tv**: a clean, ad-free, open source TV experience with zero subscriptions, zero clutter, and zero tracking.

Tested on real **Roku Streaming Stick 4K (Roku OS 16.1.4)** and built against **`rsg_version=1.3`** (passes Roku Developer Dashboard Static Analysis with **0 errors**).

## Screenshots (Native Roku TV)

All screenshots below are real captures from a Roku Streaming Stick 4K. Background third-party channel logos are blurred for copyright hygiene.

| Settings | Wallpaper Gallery (13 CC0 + Auto-rotate) |
| :---: | :---: |
| ![Settings](screenshots/settings.png) | ![Wallpaper Gallery](screenshots/wallpapers.jpg) |

| Catalogue (Category Rows) | Phone Pairing QR | GitHub Project QR |
| :---: | :---: | :---: |
| ![Catalogue](screenshots/catalogue.png) | ![Phone Pairing QR](screenshots/pairing-qr.png) | ![GitHub Project QR](screenshots/github-qr.png) |

## Key Features

- **Zero hardcoded stream URLs**: dynamically fetches public streams from `iptv-org/api` client-side and verifies live `#EXTM3U` manifests before displaying channels.
- **Remote security & blocklist sync**: loads `config.json` and `blocklist.json` from GitHub Pages (remote-first, fail-closed) supporting `domain`, `channel`, and `killSwitch` entries. Automatically re-checks every `syncIntervalMinutes` (default: 2 minutes).
- **Native TV Guide & Catalogue**: full-screen dark timeline grid (`TvGuideScene`) and multi-row category catalogue toggleable with the `*` (options) button.
- **Minimalist HLS Video Player**: auto-hiding top and bottom bars (4s timeout), center `OK` / `Play` to pause/resume, `Left` / `Right` for -10s / +10s seek, `Up` / `Down` for next/previous channel, and numeric zap (`0-9`).
- **Visual Wallpaper Gallery**: displays all 13 CC0 wallpapers in a 5x3 grid with a persisted auto-change interval (`Off`, `5 min`, `15 min`, `30 min`).
- **QR Code Pairing & GitHub Modal**: displays scannable QR codes for Nostr mobile pairing and the official GitHub repository.
- **Device-based Privacy**: uses only the Roku device's own locale and country (`roDeviceInfo`), with no external IP geolocation requests.
- **4 UI Languages**: synchronized `en`, `fr`, `es`, and `de` locales.
- **Deep Linking Ready**: supports both launch arguments (`sub Main(args)`) and runtime `roInputEvent` (`supports_input_launch=1`), including neutral screen routes (`contentId=settings`, `contentId=guide`) and channel IDs.

## Automatic Installer (Human or AI Agent)

Use the zero-dependency Python installer to discover your Roku via SSDP, guide Developer Mode setup, upload the zip via the official local API, and launch FreeYourTV automatically:

```bash
# Interactive mode (SSDP discovery + guided prompt)
python3 scripts/install-roku.py

# Pre-flight diagnostics (detects VPN, SSDP, ports 80/8060/8085, package health)
python3 scripts/roku/diagnose.py --json

# Offline demo / dry-run mode (works with no TV or VPN enabled)
python3 scripts/roku/demo.py

# Read BrightScript debug logs & official beacons (port 8085)
python3 scripts/roku/logs.py --ip <ROKU_IP> --json

# Non-interactive mode (CI / AI agents)
ROKU_DEV_PASSWORD="your-password" python3 scripts/install-roku.py --ip <ROKU_IP>
```

See [scripts/roku/AI_INSTALL_PROMPT.md](../scripts/roku/AI_INSTALL_PROMPT.md) for a ready-to-use prompt with the full error-handling decision tree for AI agents.

## Manual Install (No AI, No Terminal)

1. Download the latest `free-your-tv-roku-*.zip` from [GitHub Releases](https://github.com/Bwillou1/free-your-tv/releases/latest).
2. On your Roku, enable **Developer Mode** using your remote: `Home` (3x) -> `Up` (2x) -> `Right` -> `Left` -> `Right` -> `Left` -> `Right`, then set a `rokudev` password and reboot.
3. On your computer or phone (same Wi-Fi), open `http://<ROKU_IP>` in a browser and sign in with username `rokudev` and your password.
4. Click **Upload**, select the downloaded `.zip`, and click **Install** to launch FreeYourTV.

## Building the Zip Package

Always zip the **contents** of `roku/` so `manifest` is at the archive root:

```bash
cd roku
zip -r -X ../free-your-tv-roku.zip manifest source components data images locale -x "*.DS_Store" "*__MACOSX*"
```

## License

MIT License. See the repository root `LICENSE` and `LEGAL.md` files for details.
