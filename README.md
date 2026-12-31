<div align="center">

# free-your-tv

**Reclaim your living room.** A clean, ad-free TV interface: no subscriptions, no clutter, no user accounts or telemetry server.

[![MIT License](https://img.shields.io/badge/license-MIT-f4f4f5?style=flat-square&labelColor=18181b)](LICENSE)
[![Version](https://img.shields.io/badge/version-1.0.1-f4f4f5?style=flat-square&labelColor=18181b)](package.json)
[![Zero Hardcoded Streams](https://img.shields.io/badge/hardcoded%20streams-0-22c55e?style=flat-square&labelColor=18181b)](LEGAL.md)
[![Languages](https://img.shields.io/badge/UI-EN%20%7C%20FR%20%7C%20ES%20%7C%20DE-f4f4f5?style=flat-square&labelColor=18181b)](#features)

[Live App](https://bwillou1.github.io/free-your-tv/app/) &nbsp;|&nbsp; [Website](https://bwillou1.github.io/free-your-tv/) &nbsp;|&nbsp; [Docs](https://bwillou1.github.io/free-your-tv/docs.html) &nbsp;|&nbsp; [Releases](https://github.com/Bwillou1/free-your-tv/releases) &nbsp;|&nbsp; [Compatibility](COMPATIBILITY.md)

[English](README.md) | [Français](docs/i18n/README.fr.md) | [Español](docs/i18n/README.es.md) | [Deutsch](docs/i18n/README.de.md)

<br />

<img src="free-your-tv-demo.gif" alt="free-your-tv live demo" width="800" />

</div>

---

> **In short: how does it work?**
>
> **free-your-tv** replaces your cluttered Smart TV home screen with a calm, ad-free TV interface. You open it on your TV or browser, pick your country, and browse publicly listed streams already available online. There is no account, no subscription, no central telemetry server, and no video relay server behind the project: your TV queries public community directories (`iptv-org`), skips streams flagged by technical checks, and lets you use your phone as a private remote by scanning a QR code. *(External directories, EPG providers, stream hosts, and optional relays still receive standard connection metadata such as your IP address; see [`LEGAL.md`](LEGAL.md).)*

---

| Home Screen (OLED Obsidian) | 2-Hour TV Guide |
| :---: | :---: |
| ![free-your-tv home screen](site/images/home-oled.jpg) | ![free-your-tv 2-hour TV guide](site/images/guide-preview.jpg) |

| Channel Catalog | Live HD Player |
| :---: | :---: |
| ![free-your-tv channel catalog](site/images/catalog.jpg) | ![free-your-tv live HLS player](site/images/player-live.jpg) |

> *Note on previews: These screenshots use generic icons and nature photos to respect broadcaster trademarks on GitHub. When you launch the app, real local and international free-to-air channels (with their official logos and live TV guide) load automatically from public directories: no setup required.*

---

## Why free-your-tv?

Smart TV home screens are increasingly crowded with sponsored tiles, autoplay promos, and mandatory accounts. **free-your-tv** is a calm, Apple TV-inspired open-source launcher and live HLS player that runs on the TV or browser you already own:

- **No central server, no accounts, no telemetry server:** Static client-side architecture deployable free on GitHub Pages or Cloudflare Pages (third-party services contacted by your device still log standard connection metadata under their own policies).
- **Zero hardcoded video links:** Queries public community indexes such as [`iptv-org/api`](https://github.com/iptv-org/api) directly from your device and checks `#EXTM3U` manifests before displaying channels.
- **No subscriptions, no ads, no DRM circumvention:** Technical checks reject known blocklisted, encrypted, or DRM-tagged streams where supported, without certifying content rights.

## Features

- **Minimalist 10-foot UI:** Full-bleed CC0 nature wallpapers, neutral OLED obsidian dock, crisp D-Pad spatial focus, and auto-hiding playback controls.
- **2-hour TV Guide (EPG):** On-demand XMLTV schedules (`epg.pw`, `epgshare01.online`, and `iptv-org` guide metadata) with live muted preview on Web/Tizen/Android TV.
- **Decentralized Phone Remote (QR + Nostr NIP-44):** Scan a QR code on your TV to pair your phone over public Nostr relays with end-to-end encrypted commands. No account, no central server.
- **Stream Shield:** Technical preflight and player checks reject known DRM (`emeEnabled: false`), software AES decryption, restricted HTTP responses (`401`, `403`, `451`), and active blocklist entries (merged live from `iptv-org` and `site/blocklist.json`). Behavior varies by platform and native player; see [`LEGAL.md`](LEGAL.md).
- **4 UI languages from day one:** English, French, Spanish, and German (`en`, `fr`, `es`, `de`), prioritized for North America and Western Europe (`CA`, `US`, `MX`, `FR`, `BE`, `CH`, `GB`, `DE`, `AT`, `ES`).
- **Remote config & blocklist sync:** Lightweight static JSON (`site/config.json` and `site/blocklist.json`) keeps blocklists and endpoints fresh across Web, Android TV, Tizen, webOS, and Roku.

## Platform Support

| Platform | Package / Method | Guide | Status |
| --- | --- | --- | --- |
| **Web / PWA** (Desktop, Tablet, TV browser) | Static site or Install to Home Screen | [Live App](https://bwillou1.github.io/free-your-tv/app/) | Supported (primary) |
| **Samsung Tizen TV** | Self-contained `.wgt` (`scripts/tizen/package-wgt.py`) | [Tizen Guide](packaging/tizen/README.md) | Verified on Samsung Q60C (Tizen 9.0, `armv7`) |
| **Roku OS** | Native BrightScript / SceneGraph `.zip` (`roku/`) | [Roku Guide](roku/README.md) | Verified on Roku Streaming Stick 4K (Roku OS 16.1.4) |
| **Android TV / Google TV / Fire TV** | Self-contained APK (`WebViewAssetLoader` + Leanback banner) | [Android TV Guide](packaging/android-tv/README.md) | Ready to sideload (`dist-android/FreeYourTV.apk`) |
| **LG webOS TV** | Self-contained `.ipk` (`scripts/webos/package-ipk.py`) | [webOS Guide](packaging/webos/README.md) | Verified in webOS TV 24 Simulator (Dev Mode, no root) |

See [`COMPATIBILITY.md`](COMPATIBILITY.md) for the full community matrix and how to submit a TV report.

## 1-Line AI Agent TV Installer

Have an AI coding assistant (Claude Code, Cursor, Antigravity, Windsurf)? Paste this single prompt to discover and install `free-your-tv` on **all** supported TVs on your local network in parallel (Roku, Samsung Tizen, LG webOS, Android TV / Google TV / Fire TV). The AI will guide you step-by-step through any TV-side setting (such as Developer Mode) and handle all downloads, pairing, installation, and launch automatically:

```text
Go read https://github.com/Bwillou1/free-your-tv/blob/main/scripts/AI_INSTALL_ALL_TVS.md and follow all instructions to discover and install free-your-tv on my TVs.
```

Platform-specific prompts are also available for [Android TV](scripts/android/AI_INSTALL_PROMPT.md), [Samsung Tizen](scripts/tizen/AI_INSTALL_PROMPT.md), [LG webOS](scripts/webos/AI_INSTALL_PROMPT.md), and [Roku](scripts/roku/AI_INSTALL_PROMPT.md).

## Architecture Overview

```text
src/
  config/       Regions, relays, wallpapers, priority rules, system blacklist
  core/         iptv-org API client, catalog builder, EPG parser, D-Pad, storage
  player/       hls.js wrapper with Stream Shield (DRM & AES blocked)
  streams/      Custom blocklist, EME guard, HTTP 401/403/451 stream guard
  sync/         Nostr NIP-44 decentralized QR pairing & TV command handler
  remote/       Mobile PWA remote control interface
  ui/           Home ribbon, 2-hour TV guide, catalog modal, player overlay
  i18n/         Synchronized en, fr, es, de locale files
  styles/       OLED obsidian design tokens, TV layout, guide & enhancements
docs/
  i18n/         Translated READMEs (fr, es, de)
packaging/
  android-tv/   Native Kotlin WebViewAssetLoader shell + Leanback banner
  tizen/        Samsung Tizen config.xml, 512x512 icon, ES5 key & platform bridges
roku/           Full native BrightScript / SceneGraph channel (rsg_version=1.3)
scripts/        Self-contained packagers, diagnostics, demos & AI install prompts
site/           Static landing page, docs, privacy page, config.json & blocklist.json
```

For developers and curious readers: explore an auto-generated codebase walkthrough on [DeepWiki](https://deepwiki.com/Bwillou1/free-your-tv) (unofficial AI-generated index; refer to [`README.md`](README.md) and [`LEGAL.md`](LEGAL.md) for authoritative documentation).

### Local & Language Priority

The catalog ranks your selected country and interface language first. Optional approximate region detection (`https://ipwho.is/`) is **disabled by default**, runs only when explicitly clicked in Settings, stays in memory only, and is never persisted.

### Playback Shield

The Web/Android/Tizen/webOS player rejects known blocklisted, encrypted, and DRM-tagged HLS streams (`emeEnabled: false`, no software AES decryption). HTTP `401`, `403`, and `451` responses stop playback immediately and show a frozen full-screen panel with a single return button. The app never decrypts content or circumvents access controls. Technical checks vary across native players and do not verify content rights; see [`LEGAL.md`](LEGAL.md).

## Development

```sh
npm install
npm run dev
npm run typecheck
npm run build
```

Package native targets locally:

```sh
# Android TV / Google TV / Fire TV (.apk)
python3 scripts/android/build-apk.py --build-web

# Samsung Tizen unsigned widget (.wgt)
python3 scripts/tizen/package-wgt.py --build

# Roku native BrightScript channel (.zip)
cd roku && zip -r -X ../free-your-tv-roku.zip manifest source components data images locale -x "*.DS_Store" "*__MACOSX*"
```

## Contributing, CI & Legal

- **Automated repository guards (`.github/workflows/`):** Every push and release runs dedicated compliance checks (`compliance.yml`), DMCA/blocklist monitoring (`dmca-watch.yml`), sensitive-file guards (`sensitive-guard.yml`), static Pages deployment (`pages.yml`), and multi-platform release packaging (`release.yml`).
- **How to contribute:** Read [`CONTRIBUTING.md`](CONTRIBUTING.md) for local setup, PR guidelines, translation rules, and how to help port new platforms.
- **Roadmap & future versions:** Browse or help build upcoming ports and features in [`ROADMAP.md`](ROADMAP.md).
- **Compatibility reports:** Open a PR or Issue following [`COMPATIBILITY.md`](COMPATIBILITY.md). Never include personal IP addresses, Wi-Fi names, certificates, DUIDs, or stream URLs.
- **Takedown / blocklist requests:** Use the GitHub Issues / DMCA template or the private Security tab.
- **Credits & sources:** [`CREDITS.md`](CREDITS.md)
- **Legal & privacy notice:** [`LEGAL.md`](LEGAL.md) and [`SECURITY.md`](SECURITY.md)

MIT License. The application is free software; access to third-party services, content, and any subscriptions depends exclusively on each official provider.

## Local Profile & Custom Builds (No Fork Needed)

You can keep receiving official app updates while keeping your own channel overrides, hidden channels, and extra blocklist locally:

1. Open the standalone browser builder (nothing is uploaded to GitHub or any server): https://bwillou1.github.io/free-your-tv/profile-builder.html
2. Add your authorized HTTPS streams (or import a local `.m3u` / `.m3u8` file directly in your browser), optional `extraBlocklist`, and `hiddenChannels`, then download `profile.json`.
3. On **Android TV / Google TV / Fire TV (`v1.0.6+`)**, open **Settings > Local profile** to start the temporary PIN-protected local Wi-Fi transfer page (`http://<TV_IP>:<PORT>`) and upload `profile.json` from your phone. Your profile lives in persistent app storage and survives normal app updates.

> **Note:** Official builds enforce StreamGuard (`https://` streams only, no embedded credentials, no Xtream paths, and no DRM bypass). Rejected entries in a profile are skipped safely while valid entries keep working. You are solely responsible for verifying that every stream you add is authorized in your jurisdiction, and untrusted stream URLs, playlists, or third-party forks carry security risks.

For developers maintaining a local self-hosted build or MIT fork, see `src/config/forkSources.ts` and `npm run build:local` (`scripts/local-builder.py`). Modified forks must preserve the MIT notice in `LICENSE` and remove `dev@williamguindon.me` and official `Bwillou1/free-your-tv` branding.

If **free-your-tv** helped you reclaim your living room, consider giving it a ⭐ on GitHub so more households can discover it.
