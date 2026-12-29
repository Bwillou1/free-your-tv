# TV Compatibility Matrix

Community-maintained compatibility table for `free-your-tv`.
To add your TV model, open a Pull Request or Issue with the model name, OS version, and what worked. Do not include personal IP addresses, Wi-Fi names, or stream URLs.

| Platform | Device / Engine | Method | D-Pad | Live HLS | EPG | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| Desktop / Tablet | Chrome, Edge, Firefox, Safari | Web / PWA | Yes | Yes | Yes | Primary tested web environment |
| Android TV / Google TV | Thin WebView shell (`packaging/android-tv/`) | ADB sideload | Planned | Planned | Planned | Needs real-device report |
| Fire TV Stick | Silk browser or WebView shell | Browser / ADB | Planned | Planned | Planned | Needs real-device report |
| LG webOS | webOS browser or `.ipk` (`packaging/webos/`) | Browser / `ares-install` | Planned | Planned | Planned | Needs real-device report |
| Samsung Tizen | Tizen browser or `.wgt` (`packaging/tizen/`) | Browser / `tizen install` | Planned | Planned | Planned | Needs real-device report |
| Roku OS | Native BrightScript / SceneGraph (`packaging/roku/`) | Developer Mode ZIP | Starter ready | Starter ready | Not yet | Syncs `site/config.json` and `site/blocklist.json` |

## Testing Checklist for Contributors

When submitting a device report, note:

- Brand, model, and OS/firmware version
- Method used (browser URL, sideloaded `.apk` / `.ipk` / `.wgt`, or Roku ZIP)
- Whether Arrow keys, OK/Enter, and Back/Escape navigate cleanly
- Whether HLS playback starts smoothly and returns cleanly on Back
- Whether HTTP 401/403/451 or DRM errors stop playback immediately
