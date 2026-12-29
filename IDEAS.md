# Ideas & Future Versions

Community wishlist for upcoming platforms, ports, and features for `free-your-tv`.
Nothing in this file is promised or on a fixed deadline. If you want to build or test one of these ideas, open a GitHub Issue to coordinate and read [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Platform Ports

- **LG webOS (`.ipk`):** Finish and test the starter template in `packaging/webos/` on real LG webOS hardware (D-Pad/Magic Remote, HLS playback, `ares-package` release artifact).
- **Apple TV (tvOS):** Native SwiftUI / AVPlayer wrapper or companion client that syncs `site/config.json`, `site/blocklist.json`, and Nostr NIP-44 remote pairing.
- **Linux HTPC / Raspberry Pi Kiosk:** Lightweight Wayland/Chromium or Electron fullscreen image for turning a Raspberry Pi or mini-PC into a quiet TV box.
- **Desktop Companion App (macOS, Windows, Linux):** Optional Tauri/Electron wrapper for native fullscreen playback, keyboard shortcuts, and automatic updates without browser chrome.
- **Game Console Browsers (Xbox / PlayStation):** Audit controller navigation (`Gamepad API` / D-Pad) and HLS playback compatibility in console browsers.

## Features & UX

- **EPG Search & Reminders:** Search across the next 24 hours of programmes and trigger discreet on-screen notifications when a show starts.
- **Multi-Room Nostr Sync:** Share favorites, regional order, and blocklist preferences across multiple TVs in the same home using encrypted Nostr events.
- **Offline / Low-Bandwidth Mode:** Smarter thumbnail and EPG caching plus graceful fallback UI when a home connection drops.
- **Community Themes:** Additional calm, OLED-safe visual presets (beyond the default dark obsidian dock).
- **More UI Languages:** Add community-maintained locales (for example: Italian, Portuguese, Dutch, Polish) across `src/i18n/` and `roku/locale/`.
- **Automated Hardware Smoke Tests:** Simple test checklist and verification script contributors can run when submitting entries to [`COMPATIBILITY.md`](COMPATIBILITY.md).

## Non-Goals (Principles We Keep)

To stay true to the project vision, we do **not** plan to add:

- Centralized user accounts, cloud servers, or analytics/tracking.
- Hardcoded video stream URLs, static `.m3u` / `.m3u8` playlists, or copyrighted media.
- DRM bypass, token scraping, or access-control circumvention.
- Ads, sponsored tiles, or cluttered sidebars.

## Have a New Idea?

Open a Feature Request on GitHub using the `.github/ISSUE_TEMPLATE/feature_request.yml` template. Include the target platform or use case, why it fits a calm zero-server TV experience, and whether you are willing to help build or test it.
