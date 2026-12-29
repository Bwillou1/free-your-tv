# free-your-tv

Reclaim your living room. A clean, open-source TV interface (MIT License). The application is free software; access to third-party services, content, and any subscriptions depends exclusively on each official provider.

[English](README.md) | [Français](README.fr.md) | [Español](README.es.md) | [Deutsch](README.de.md)

## Architecture

free-your-tv is a client-only TV/PWA. It has no application server and does not commit IPTV directory snapshots to Git.

The client loads public metadata directly from the official `iptv-org` API:

- `channels.json`, `streams.json`, `logos.json`, `feeds.json`
- `categories.json`, `locales.json`, `guides.json`, `blocklist.json`

`src/core/iptvClient.ts` owns the dynamic requests. Catalog responses are cached in IndexedDB; XMLTV/text responses use the Cache API. Stale browser snapshots can be used when a public endpoint is unavailable. `src/streams/customBlocklist.ts` contains only project-owned local rules and is merged with the live official blocklist.

`guides.json` identifies XMLTV source documents. `src/core/epg.ts` fetches and parses those documents on demand, then shows the current and upcoming programmes on the home screen and in the player mini-guide. No EPG export is stored in the repository.

## Local and language priority

The catalog ranks the selected country and interface language first, then uses feed languages, broadcast areas, and an approximate IP region to prioritize local channels. Geolocation uses the lightweight `https://ipwho.is/` endpoint in memory only. Explicit VPN, proxy, datacenter, or timezone-inconsistent results are ignored in favor of the user's selected region and language. The IP response is never persisted.

Native applications appear only when reported by `window.AndroidLauncher.getInstalledApps`. Web/TV shortcuts appear on the home ribbon and in a separately labelled catalog row without requiring pairing, and are never described as installed native applications.

## TV and Roku navigation

The home ribbon keeps an active index while scrolling with `scrollIntoView`. Down moves from the ribbon to the compact live EPG and then to the applications catalog. The player provides a dedicated full-screen view, a HUD that hides after three seconds of inactivity, numeric zapping, and an EPG mini-guide.

Keyboard and TV-remote handling supports arrows, Enter/OK, Escape, and Backspace. Focus remains visible without requiring pointer hover. Android TV system controls are exposed only through the native Android bridge; universal web settings remain available on Roku and other browsers.

## Playback shield

The player rejects blocklisted, encrypted, and DRM-protected HLS streams. HTTP 401, 403, and 451 responses also stop playback and replace the viewing area with a full-screen frozen panel and one return button. The app does not decrypt content or circumvent access controls.

Video uses native inline playback attributes. Devices with at least six hardware threads receive only the optional lightweight `contrast(1.03) saturate(1.04)` CSS enhancement; no WebGL shader or heavy software filter is applied.

## Development

```sh
npm install
npm run dev
npm run typecheck
npm run build
```

See `scripts/AI_INSTALL_ALL_TVS.md` for the single master AI agent prompt that discovers and installs FreeYourTV on **all** supported TVs on your network in parallel (Roku, Samsung Tizen, Android TV / Google TV / Fire TV). See `PROMPT.md` for legacy manual LAN notes, `packaging/README.md` for webOS, Tizen, Android TV, and Roku templates, `packaging/android-tv/README.md` for Android TV setup (`scripts/android/AI_INSTALL_PROMPT.md`), `packaging/tizen/README.md` for Samsung Tizen TV setup (`scripts/tizen/AI_INSTALL_PROMPT.md`), `roku/README.md` for Roku setup (`scripts/roku/AI_INSTALL_PROMPT.md`), `COMPATIBILITY.md` for the TV compatibility matrix, `CREDITS.md` for data and media sources, and `.github/` for community issue and pull-request templates.
