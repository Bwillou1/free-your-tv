# Credits

## Wallpapers (Wikimedia Commons CC0 / Public Domain)

All Unsplash images and generated placeholders have been removed from `public/wallpapers/`.

To populate `public/wallpapers/` with genuine high-resolution (`>= 1920px`) CC0 or Public Domain photographs from Wikimedia Commons, run the included script on a machine with access to `commons.wikimedia.org`:

```bash
node scripts/fetch-wikimedia-wallpapers.mjs
```

The script queries `https://commons.wikimedia.org/w/api.php`, strictly accepts only `CC0` or `Public domain` images (`extmetadata.LicenseShortName`), and prints each photographer's name, license, and Wikimedia Commons file title for attribution.

## Channel Directory

Live public channel metadata is queried dynamically client-side from `iptv-org/api` (`https://iptv-org.github.io/api`). No video stream URLs are stored in this repository.
