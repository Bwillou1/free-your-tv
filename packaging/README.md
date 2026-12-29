# TV Platform Packaging

This directory contains source-only packaging configurations for running `free-your-tv` on major Smart TV and streaming platforms. No prebuilt binaries (`.apk`, `.ipk`, `.wgt`, `.zip`) are committed to this repository.

## Shared Remote Config and Blocklist

Every platform stays connected to two lightweight JSON files deployed by GitHub Pages:

- **`https://bwillou1.github.io/free-your-tv/config.json`** (`site/config.json`): API base URL, EPG templates, wallpaper base URL, default country, feature flags, and list of blocklist sources.
- **`https://bwillou1.github.io/free-your-tv/blocklist.json`** (`site/blocklist.json`): project-specific blocklist merged with the live `iptv-org` community blocklist on every client.

## Platforms

| Platform | Folder | Format | Packaging Mode | Remote config + blocklist? |
| --- | --- | --- | --- | --- |
| Android TV / Google TV / Fire TV | `packaging/android-tv/` | `.apk` (Kotlin `WebViewAssetLoader` shell) | Self-contained (`dist/` bundled inside APK) | Yes (`config.json` + `blocklist.json`) |
| Samsung Tizen | `packaging/tizen/` | `.wgt` (Tizen TV web package) | Self-contained (`dist/` bundled inside `.wgt`) | Yes (`config.json` + `blocklist.json`) |
| Roku OS | `../roku/` | `.zip` (native BrightScript / SceneGraph) | Native Roku channel (`rsg_version=1.3`) | Yes (`config.json` + `blocklist.json`) |
| LG webOS | `packaging/webos/` | `.ipk` (webOS web app) | Template (`ares-package`) | Yes (`config.json` + `blocklist.json`) |

## Quick Build Commands

### 1. Android TV / Google TV / Fire TV (`.apk`)

See [`packaging/android-tv/README.md`](android-tv/README.md). Builds a self-contained APK serving `dist/` locally over `https://appassets.androidplatform.net/assets/www/index.html` with Leanback banner and native D-Pad/media key mapping.

```bash
python3 scripts/android/build-apk.py --build-web
```

Output: `dist-android/FreeYourTV.apk`

### 2. Samsung Tizen (`.wgt`)

See [`packaging/tizen/README.md`](tizen/README.md). Bundles `dist/`, `config.xml`, the 512x512 `icon.png`, and the ES5 `js/tizen-*.js` remote/platform bridges into a self-contained unsigned widget ready to sign with your Samsung Certificate Manager profile.

```bash
python3 scripts/tizen/package-wgt.py --build
```

Output: `dist-tizen/FreeYourTV.wgt`

### 3. Roku OS (`.zip`)

The production native BrightScript / SceneGraph Roku channel lives in [`../roku/`](../roku/README.md) (tested on Roku Streaming Stick 4K, Roku OS 16.1.4). Zip the **contents** of `roku/` so `manifest` is at the archive root:

```bash
cd roku
zip -r -X ../free-your-tv-roku.zip manifest source components data images locale -x "*.DS_Store" "*__MACOSX*"
```

(The older `packaging/roku/` folder is retained only as a minimal reference skeleton.)

### 4. LG webOS (`.ipk`)

Requires `@webos-tools/cli` (`ares-package`, `ares-install`). Add `icon.png` (80x80) and `largeIcon.png` (130x130) inside `packaging/webos/` before packaging.

```bash
ares-package packaging/webos
ares-install com.bwillou1.freeyourtv_1.0.1_all.ipk --device <your-tv>
```

## Legal and DMCA Notice

None of these wrappers or native channels contain video stream URLs, DRM bypass code, or copyrighted media. All live discovery happens client-side through public community directories. See [`../LEGAL.md`](../LEGAL.md).
