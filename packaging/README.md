# TV Platform Packaging

This directory contains source-only packaging templates for running `free-your-tv` on major Smart TV and streaming platforms. No prebuilt binaries (`.apk`, `.ipk`, `.wgt`, `.zip`) are committed to this repository.

## Auto-Update and Hybrid Architecture

Every platform stays connected to two lightweight JSON files deployed by GitHub Pages:

- **`https://bwillou1.github.io/free-your-tv/config.json`** (`site/config.json`): API base URL, EPG template, wallpaper base URL, default country, and list of blocklist sources.
- **`https://bwillou1.github.io/free-your-tv/blocklist.json`** (`site/blocklist.json`): your repository-specific blocklist merged with the `iptv-org` community blocklist on every client.

For **LG webOS**, **Samsung Tizen**, and **Android TV / Fire TV**, the wrapper opens `https://bwillou1.github.io/free-your-tv/app/`, so UI changes pushed to `main` deploy automatically on the next launch without reinstalling. You can also bundle the built `dist/` files locally inside the package for app store submissions while keeping `config.json` and `blocklist.json` live from GitHub Pages.

For **Roku OS**, the UI is native **BrightScript / SceneGraph** (Roku does not allow WebViews), while blocklists, API endpoints, and settings are fetched dynamically from `site/config.json` and `site/blocklist.json`.

> Note on app stores: Thin remote-loading shells work well for Developer Mode, Homebrew Channel, and direct sideloading. Official stores (Google Play, Amazon Appstore, LG Content Store, Samsung Seller Office) often prefer locally bundled assets (`dist/`) paired with remote JSON config/blocklist updates.

## Platforms

| Platform | Folder | Format | Auto-updates UI? | Remote config + blocklist? |
| --- | --- | --- | --- | --- |
| LG webOS | `packaging/webos/` | `.ipk` (web app) | Yes (or bundle `dist/`) | Yes (`config.json` + `blocklist.json`) |
| Samsung Tizen | `packaging/tizen/` | `.wgt` (web app) | Yes (or bundle `dist/`) | Yes (`config.json` + `blocklist.json`) |
| Android TV / Fire TV | `packaging/android-tv/` | `.apk` (WebView shell) | Yes (or bundle `dist/`) | Yes (`config.json` + `blocklist.json`) |
| Roku OS | `packaging/roku/` | `.zip` (BrightScript / SceneGraph) | Native UI (re-zip for UI) | Yes (`config.json` + `blocklist.json`) |

## Quick Build Commands

### 1. LG webOS (`.ipk`)

Requires `@webos-tools/cli` (`ares-package`, `ares-install`). Add `icon.png` (80x80) and `largeIcon.png` (130x130) inside `packaging/webos/` before packaging.

```bash
ares-package packaging/webos
ares-install com.bwillou1.freeyourtv_0.1.0_all.ipk --device <your-tv>
```

### 2. Samsung Tizen (`.wgt`)

Requires Tizen Studio CLI (`tizen`). Add `icon.png` (117x117) inside `packaging/tizen/` before packaging.

```bash
tizen package -t wgt -s <your-cert-profile> -- packaging/tizen
tizen install -n free-your-tv.wgt -t <your-tv>
```

### 3. Android TV / Fire TV (`.apk`)

See [`packaging/android-tv/README.md`](android-tv/README.md). Includes a Leanback launcher manifest and a full-screen `WebView` activity pointing to GitHub Pages with D-Pad and Back key handling.

### 4. Roku OS (`.zip`)

Roku OS does not allow WebViews or loading remote HTML/JavaScript applications. The `packaging/roku/` folder provides a starter BrightScript + SceneGraph channel skeleton (`manifest`, `source/main.brs`, `components/MainScene.xml`, `components/MainScene.brs`) that you can sideload in Roku Developer Mode after adding PNG icons (`mm_icon_focus_hd.png`, `splash_screen_hd.png`).

```bash
cd packaging/roku && zip -r ../../free-your-tv-roku.zip manifest source components images
```

## Legal and DMCA Notice

None of these wrappers contain video stream URLs, DRM bypass code, or copyrighted media. All live discovery happens client-side through public community directories. See [`../LEGAL.md`](../LEGAL.md).
