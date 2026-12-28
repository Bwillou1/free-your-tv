# Building Add-ons and Extensions for free-your-tv

**free-your-tv** welcomes community contributions that keep the application zero-server, lightweight, ad-free, and DMCA-safe.

## Rules for Every Add-on or Contribution

1. **Zero hardcoded stream URLs:** Never commit `.m3u` or `.m3u8` video links to this repository.
2. **Official links only for broadcaster shortcuts:** Web and Android intent shortcuts must point to official broadcaster sites or package names.
3. **No tracking or ads:** Do not add analytics scripts, ad pixels, or external tracking SDKs.
4. **Keep UI copy localized:** Keep `src/i18n/en.json`, `fr.json`, `es.json`, and `de.json` in sync when adding new interface strings.

---

## What You Can Contribute

### 1. Regional Priority Channel Lists
Edit `src/config/priorityChannels.ts` to improve the default ranking of mainstream public broadcasters for your country (using public channel names only, zero stream URLs).

### 2. Official Free App Shortcuts
Add official free streaming apps to `src/data/appsRegistry.json`:

```json
{
  "id": "app-example",
  "name": "Example TV",
  "androidPackage": "com.example.tv",
  "deepLink": "exampletv://",
  "webUrl": "https://www.example.com",
  "brandColor": "#111113",
  "textColor": "#FFFFFF",
  "regions": ["CA"]
}
```

### 3. New Languages (i18n)
Add a locale file in `src/i18n/` matching the keys in `src/i18n/en.json`, then register it in `src/i18n/index.ts`.

### 4. CC0 Landscape Wallpapers
Place CC0-licensed 16:9 images in `public/wallpapers/`, register them in `src/config/wallpapers.ts`, and document author and license in `CREDITS.md`.

### 5. Public Dynamic Playlist Indexes
To support an additional region or legal FAST directory, add the public CORS-enabled directory URL in `src/core/publicPlaylists.ts` and ensure every channel passes through `getStreamRejection()`.

---

## Submitting Your Add-on

Open a Pull Request on `https://github.com/Bwillou1/free-your-tv/pulls` describing what region or feature your contribution improves.
