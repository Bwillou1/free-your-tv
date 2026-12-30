# Roadmap

Public development plan for **free-your-tv**. Features are organized by version to keep `v1.0.x` fast, minimal, reliable, and compliant while planning future polish and exploration.

## v1.0.x (Current: Stable Core)

- Minimalist, ad-free, D-Pad navigable live TV launcher and universal web player (Web/PWA, Roku, Samsung Tizen, Android TV WebView).
- Dynamic client-side catalog powered by `iptv-org/api` (zero hardcoded video stream URLs).
- Central remote control plane in `site/config.json` (~2 KB gzipped payload) controlling kill-switch, per-feature flags, per-platform flags, dynamic security rules, Nostr relays, theme colors, and wallpapers.
- Multi-layer stream shield: `site/blocklist.json` (519 entries: DMCA, watch-list, pay-TV, coalition audits), live `iptv-org` blocklist sync, HLS encryption/DRM rejection, `#KODIPROP` / `#EXT-X-SESSION-DATA` checks, private CDN token-auth blocking, HTTP `401`/`403`/`451` handling, SSRF and static VOD filtering in custom streams, and instant tile pruning on every remote sync.
- Persistent Nostr pairing (NIP-44 encrypted) with QR code and 8-character session code (`XXXX-XXXX`), plus one-click revocation.
- Automated GitHub Actions workflows: CI compliance (`compliance.yml`), 6-hour `github/dmca` auto-watch (`dmca-watch.yml`), multi-bot PR advisory review (`pr-review-bot.yml`), and sensitive data/URL redaction (`sensitive-guard.yml`).
- Strict active-country filtering with `world` row disabled by default and opt-in `ipwho.is` region detection disabled by default.

## v1.1 (Planned: Essential Comfort & Polish)

- **Duplicate Channel Merging:** Group multiple feeds (`SD`, `HD`, `FHD`) of the same channel into a single clean tile with a quality selector instead of cluttering the ribbon.
- **First-Launch Legal Notice:** Minimalist single-screen notice with one D-Pad-focused OK button, wired to `requireDisclaimerVersion` in `site/config.json` so it only reappears when `LEGAL.md` changes materially.
- **On-Screen Remote Shortcut Guide:** Discreet overlay shown on request (or on first hint) listing D-Pad, OK, Back, `*`, and numeric zap shortcuts.
- **Automatic Fallback EPG:** Automatically switch to backup public XMLTV providers (such as `epgshare01.online` or `acidjesuz/EPGtalk`) when `epg.pw` is unreachable.
- **Weather + Clock Screensaver:** Optional calm ambient screensaver combining CC0 landscape wallpapers, a large readable clock, and discreet local weather.
- **Custom Wallpaper Import:** Let users import their own local landscape wallpaper (`localStorage`/local file only, zero upload to any server) alongside the curated CC0 gallery.
- **Automatic Day / Night Theme:** Gently dim UI contrast and wallpaper brightness in the evening based on local device time.

## v1.2 (Planned: Ambient Radio, Household & Companion Calibration)

- **Ambient Radio Mode (foundation already ready in `src/core/radioApi.ts`, disabled via `features.radio: false`):**
  - Dynamic client-side integration with the open-source [Radio Browser API](https://www.radio-browser.info/) (zero hardcoded audio URLs, HTTPS-only, filtered through `remoteGate`).
  - Browse local radio stations by active country with clean D-Pad controls and optional ambient listening during the screensaver.
- **Canada Bilingual Companion Mode (Exploratory, Terms-Permitted Only):**
  - Many Canadian viewers mute a free over-the-air English broadcast and listen to a local French radio call alongside it.
  - Design goal: clearly document the concept and guide the user through a short **30 to 40 second calibration wait** while calm ambient imagery is displayed so the app can measure audio playback readiness and let the user align the French radio delay with the English video stream (manual or assisted sync offset).
  - Compliance constraint: only operate with user-selected or officially permitted streams/links; never bypass broadcaster Terms of Use, DRM, paywalls, or regional restrictions, and never extract, relay, or re-host third-party audio or video feeds.
- **Local Household Profiles:** Zero-account, zero-password local profiles (e.g., Main, Kids, Family) keeping separate favorites on device.
- **Kids Mode with Local PIN:** Filter catalog rows to `kids`, `family`, `education`, and `documentary` categories behind an optional local PIN.
- **Additional UI Locales:** Extend the modular `i18n` layer beyond `en`, `fr`, `es`, and `de` (candidates: `it`, `pt`, `nl`, `pl`).
- **LG webOS Privacy & Telemetry Hardening Guide / Companion:**
  - Document and assist non-root privacy setups for LG webOS TVs via **Developer Mode** (using `luna-send-pub` commands and *webOS Dev Manager* to disable ACR/Live Plus, ad tracking, voice telemetry, and replace the default home launcher without rebooting).
  - Recommend network-level DNS filtering (e.g., NextDNS, Pi-hole, or AdGuard Home paired with community LG blocklists) and remote DNS configuration via Luna API (`setipv4`) to block outgoing tracking domains without requiring root access.

## v2.0 (Planned: Power Features & Multi-Device Sync)

- **In-Memory Live Timeshift (Pause / Rewind):** Optional short local buffer (1 to 5 minutes) in browser memory on capable devices, without storing recordings on disk or servers.
- **Improved Multi-Phone / Multi-TV Nostr Sync:** Smoother favorite and setting sync across multiple screens in the same household via NIP-44 encrypted Nostr relays.
- **Desktop Web Companion for Channel Sorting:** Clean mouse/keyboard view inside `/remote/` to reorder, pin, and organize favorites faster than on a TV remote.
- **Optional Home Assistant Integration:** Discreet local toggles (living room lights, movie mode) configured strictly by the user for their own LAN instance.

## v3.0 (Long-Term Exploration)

- **Multi-Sport Bilingual Audio Companion:** If the `v1.2` calibration concept proves useful and legally clean with officially permitted sources, explore extending the same optional companion-audio calibration flow to other live sports (such as football/soccer and international broadcasts).
