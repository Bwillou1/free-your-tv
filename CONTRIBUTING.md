# Contributing to free-your-tv

Thank you for helping make `free-your-tv` cleaner, faster, and compatible with more living-room devices. Every contribution counts, from a single TV compatibility report to a full platform port.

## Ways to Contribute

1. **Test a TV model:** Run `free-your-tv` on your TV and open a Pull Request or Issue updating [`COMPATIBILITY.md`](COMPATIBILITY.md).
2. **Pick a future port or feature:** Check [`ROADMAP.md`](ROADMAP.md) for open platform plans (such as LG webOS, Apple TV, Raspberry Pi kiosk, or new languages).
2. **Help port LG webOS:** `packaging/webos/` is currently an untested starter template and is intentionally excluded from GitHub Releases. If you own an LG webOS TV and want to build, test, and document a proper `.ipk` package, you are very welcome to claim it via an Issue or PR.
3. **Improve UI translations:** Keep all 4 locale files in sync across Web (`src/i18n/`) and Roku (`roku/locale/`): `en.json`, `fr.json`, `es.json`, and `de.json`.
4. **Fix bugs or polish the 10-foot UX:** Improve D-Pad spatial focus, EPG rendering, accessibility, or player performance.
5. **Report blocklist / copyright issues:** Use the dedicated `dmca_or_blocklist.yml` Issue template or submit a PR updating `site/blocklist.json`.

## Local Setup

```bash
git clone https://github.com/Bwillou1/free-your-tv.git
cd free-your-tv
npm install
npm run dev
```

Before opening a Pull Request, run the checks:

```bash
npm run typecheck
npm run build
```

## Platform Packaging & Testing

- **Android TV / Google TV / Fire TV (`.apk`):** `python3 scripts/android/build-apk.py --build-web` (see [`packaging/android-tv/README.md`](packaging/android-tv/README.md))
- **Samsung Tizen (`.wgt`):** `python3 scripts/tizen/package-wgt.py --build` (see [`packaging/tizen/README.md`](packaging/tizen/README.md))
- **Roku OS (`.zip`):** Zip the contents of `roku/` so `manifest` is at the archive root (see [`roku/README.md`](roku/README.md))

## Pull Request Checklist

1. **Create a focused branch** from `main` (for example: `fix/guide-focus` or `docs/add-shield-report`).
2. **Keep code, comments, commit messages, and documentation in English.**
3. **Keep all 4 UI locales synchronized** (`en`, `fr`, `es`, `de`) whenever adding or changing user-facing text.
4. **Never commit secrets or local environment data:** no personal IP addresses, Wi-Fi names, passwords, Samsung certificates, DUIDs, or build caches.
5. **Zero hardcoded video links:** never add static stream URLs, `.m3u` / `.m3u8` playlists, DRM bypass code, or copyrighted media.
6. **Screenshot hygiene:** if adding screenshots, blur third-party broadcaster logos/names/frames or use neutral fictional placeholders.
7. **Writing style:** avoid em-dashes and en-dashes in Markdown and public copy; use colons, commas, parentheses, or standard hyphens instead.

## How Releases Work

GitHub Releases are built automatically by [`.github/workflows/release.yml`](.github/workflows/release.yml) when a `v*` tag is pushed. Only verified, supported platforms are packaged:

- `free-your-tv-web-<tag>.zip`
- `free-your-tv-android-tv-<tag>.apk`
- `free-your-tv-tizen-unsigned-<tag>.wgt`
- `free-your-tv-roku-<tag>.zip`
- `SHA256SUMS.txt`

Prebuilt binaries are never committed to Git.

## Questions?

Open a GitHub Issue or Discussion with as much detail as possible (device model, OS version, reproduction steps, and logs without personal IPs or credentials).
