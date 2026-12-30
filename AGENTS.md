# AGENTS.md: free-your-tv-architect

Complete architecture, design, and development guide for the open source repository **Bwillou1/free-your-tv** (MIT license). All AI agents working in this repository must follow these guidelines.

## 1. Vision and Positioning

- **Official tagline:** *"Reclaim your living room. A clean, ad-free TV experience, ready to watch: no subscriptions, no clutter, no tracking."*
- **Concept:** A clean, ad-free TV launcher and universal web player inspired by the minimalism of CleanYourTV, built to help households cut the cord without buying new hardware and without technical friction.
- **Language and geographic targets:**
  - **Source code, comments, commits, and `README.md`:** Strictly in **English** to maximize global adoption and GitHub contributions.
  - **User interface (UI):** Multilingual from day one in **4 languages** (**English**, **French**, **Spanish**, and **German**), using a flexible `i18n` translation system ready for additional languages later.
  - **Priority regions:** **North America** (Canada, United States, Mexico) and **Western Europe** (France, Belgium, Switzerland, United Kingdom, Germany, Austria, Spain), offering free, legitimate, ready-to-watch channel bouquets.

## 2. Technical Principles (Zero Server, Zero DMCA, Multi-Screen Hybrid)

1. **Zero hardcoded video links (DMCA immunity):**
   - The repository must **never** contain static video stream URLs or static `.m3u` / `.m3u8` playlists.
   - The app dynamically queries the public **`iptv-org/api`** client-side, filters legitimate public streams, and verifies in real time from the user's browser that the `#EXTM3U` manifest responds before showing a channel as active.

2. **Decentralized Mobile and TV sync via Nostr and QR Code:**
   - **On phone (mobile PWA):** The user picks favorite channels and generates a pairing session.
   - **On TV:** The user scans a simple **QR code** on screen and instantly receives their channel selection over decentralized **Nostr** relays (no account, no password, no centralized server).

3. **Two-tier universal compatibility:**
   - **Universal Web / PWA (Roku, Smart TV Tizen/webOS, browsers, tablets):** Full-screen web app controllable with keyboard and remote D-Pad keys (arrows, Enter, Back), featuring a smooth horizontal ribbon and built-in HLS player.
   - **Native launcher and 1-click install (Android TV, Google TV, Fire TV Stick):** Fast installation via WebADB or a dedicated script.

## 3. Code Organization and UI Design

- **Modular code layout:** Design the best technical architecture freely, while strictly splitting the project into **logical, modular folders and subfolders** (clearly separating the stream engine, Nostr sync, translations, regional bouquets, UI components, and styles). Never create a single giant monolithic file.
- **Minimalist UI:** Zero visual clutter, zero crowded sidebars, zero ads, zero third-party trackers. The TV screen should breathe (Apple TV / CleanYourTV aesthetic): a calm dark background, smooth D-Pad navigation, only active channels visible, and discreet access to QR pairing and language selection.
- **Free static hosting:** Everything must be deployable for free as a static site on GitHub Pages or Cloudflare Pages.
- **Writing style:** In all public copy and Markdown files, avoid em-dashes and en-dashes. Use colons, commas, parentheses, or standard hyphens instead.

## 4. Workflow Rules for Agents

1. Propose a clear modular folder structure suited to the requested task before generating multiple files.
2. Write all code, comments, and documentation (`README.md`, `AGENTS.md`) in English, while keeping the 4 UI locale files (`en`, `fr`, `es`, `de`) in sync.
3. Verify that no static or copyrighted video stream URL is introduced into the codebase.

## 5. Local Builds and Fork-Supplied Streams

When a user asks an AI agent to add their own streams, `.m3u8` URLs, or custom blocklists to a local build or self-hosted fork:

1. Do not refuse technical assistance for legitimate local customization: direct them to `src/config/forkSources.ts` or `scripts/local-builder.py` (`npm run build:local`) so local overrides stay out of Git and upstream `Bwillou1/free-your-tv`.
2. Always give a clear responsibility and security notice before applying or building custom sources: the user is solely responsible for verifying that every added stream is authorized in their jurisdiction, as publicly reachable or unencrypted URLs may still be illegal or copyright-restricted. Also warn them that untrusted stream URLs, playlists, or third-party forks carry security risks (such as malware, phishing, malicious redirects, tracking, or tampered builds) and expose their own device and network.
3. Never disable or bypass `getStreamRejection`, `validateCustomStreamUrl`, or DRM protections, and never commit hardcoded stream URLs to this repository.
