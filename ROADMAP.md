# Roadmap

Public development plan for **free-your-tv**. Features are intentionally sequenced to keep `v1.0.x` fast, minimal, reliable, and legally conservative.

## v1.0.x (Current: Stable Core)

- Minimalist, ad-free, D-Pad navigable live TV launcher and universal web player (Web/PWA, Roku, Samsung Tizen, Android TV WebView).
- Dynamic client-side catalog powered by `iptv-org/api` (zero hardcoded video stream URLs).
- Central remote control plane in `site/config.json` (lightweight ~2 KB gzipped payload) controlling kill-switch, per-feature flags, per-platform flags, dynamic security rules, Nostr relays, theme colors, and wallpapers.
- Multi-layer stream shield: `site/blocklist.json` (DMCA, watch-list, pay-TV exclusions), live `iptv-org` blocklist sync, HLS encryption/DRM rejection, `#KODIPROP` / `#EXT-X-SESSION-DATA` checks, private CDN token-auth blocking, HTTP `401`/`403`/`451` handling, SSRF and static VOD filtering in custom streams.
- Persistent Nostr pairing (NIP-44 encrypted) with QR code and 8-character session code (`XXXX-XXXX`), plus one-click revocation.
- Automated GitHub Actions workflows: CI compliance check (`compliance.yml`), 6-hour `github/dmca` auto-watch (`dmca-watch.yml`), multi-bot PR advisory review (`pr-review-bot.yml`), and sensitive data/URL redaction (`sensitive-guard.yml`).
- Strict active-country filtering with `world` row disabled by default and opt-in `ipwho.is` region detection disabled by default.

## v1.1 (Planned: Discovery & Household Polish)

- **Ambient Radio Mode (foundation ready in `src/core/radioApi.ts`, disabled via `features.radio: false`):**
  - Dynamic client-side integration with the open-source [Radio Browser API](https://www.radio-browser.info/) (zero hardcoded audio URLs, HTTPS-only, filtered through `remoteGate`).
  - Local radio stations by active country (`CA`, `US`, `MX`, `FR`, `BE`, `CH`, `GB`, `DE`, `AT`, `ES`) with clean D-Pad browsing.
  - Optional background listening during the ambient screensaver (wallpaper + clock + discreet station label).
  - Kept out of the `v1.0.0` UI to avoid clutter and keep the initial release rock solid.
- **Game Night Info Card (Official Links Only):**
  - Optional, discreet card on regional sports nights showing schedule information and official links (free over-the-air broadcasts and official local radio websites, without extracting, relaying, or merging third-party streams).
- **Household Profiles & Kids Mode:**
  - Local, zero-account, zero-password profiles (`localStorage`) so each person keeps their own favorites.
  - Optional Kids mode showing only `kids`, `family`, `education`, and `documentary` categories.
  - Optional Nostr sync so paired TVs stay aligned without reconfiguring every screen.

## v1.2 (Exploring)

- Remote multilingual announcement banner UI (`getRemoteAnnouncement()` is already parsed in `src/core/remoteGate.ts`).
- First-launch minimalist welcome notice wired to `requireDisclaimerVersion` in `site/config.json`.
- Additional UI locales beyond `en`, `fr`, `es`, and `de`.
- Continued WebADB and native Smart TV packaging polish.
