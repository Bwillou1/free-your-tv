# TV Platform Packaging

This directory contains source-only packaging templates for running `free-your-tv` on major Smart TV and streaming platforms. No prebuilt binaries (`.apk`, `.ipk`, `.wgt`, `.zip`) are committed to this repository.

## Auto-Update Architecture (Thin Web Shell)

For **LG webOS**, **Samsung Tizen**, and **Android TV / Fire TV**, the wrapper opens the hosted GitHub Pages app:

`https://bwillou1.github.io/free-your-tv/app/`

Whenever you push a change to `main`, GitHub Actions rebuilds and redeploys GitHub Pages. Installed thin shells receive the new web UI and features automatically on their next launch, without requiring users to reinstall the package.

> Note on app stores: Thin remote-loading shells work well for Developer Mode, Homebrew Channel, and direct sideloading. Official stores (Google Play, Amazon Appstore, LG Content Store, Samsung Seller Office) often prefer locally bundled assets and store-reviewed updates.

## Platforms

| Platform | Folder | Format | Auto-updates via GitHub Pages? |
| --- | --- | --- | --- |
| LG webOS | `packaging/webos/` | `.ipk` (web app) | Yes |
| Samsung Tizen | `packaging/tizen/` | `.wgt` (web app) | Yes |
| Android TV / Fire TV | `packaging/android-tv/` | `.apk` (WebView shell) | Yes |
| Roku OS | `packaging/roku/` | `.zip` (BrightScript / SceneGraph) | Data only (no WebView in Roku OS) |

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
