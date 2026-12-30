# TV Compatibility Matrix

Community-maintained compatibility table for `free-your-tv`.
To add your TV model, open a Pull Request or Issue with the model name, OS version, and what worked. Do not include personal IP addresses, Wi-Fi names, certificates, DUIDs, or stream URLs.

| Platform | Device / Engine | Method | D-Pad | Live HLS | EPG | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| Desktop / Tablet | Chrome, Edge, Firefox, Safari | Web / PWA | Yes | Yes | Yes | Primary tested web environment |
| Samsung Tizen | Samsung Q60C 43" QLED (`QN43Q60CAFXZC`, Tizen 9.0, `armv7`) | Self-contained `.wgt` (`scripts/tizen/package-wgt.py`) | Yes | Yes | Yes | Verified on real hardware: 20-row virtualized TV Guide, Pause/Seek, native remote keys |
| Roku OS | Roku Streaming Stick 4K (Roku OS 16.1.4, `rsg_version=1.3`) | Native BrightScript / SceneGraph `.zip` (`roku/`) | Yes | Yes | Yes | Verified on real hardware; passes Roku Static Analysis with 0 errors |
| Android TV / Google TV | Native Kotlin `WebViewAssetLoader` shell (`packaging/android-tv/`) | ADB sideload `.apk` (`scripts/android/build-apk.py`) | Ready | Ready | Ready | Self-contained APK with Leanback banner, media keys, and overscan margins; community device reports welcome |
| Fire TV Stick | Amazon Silk browser or `WebViewAssetLoader` APK | Browser / ADB | Ready | Ready | Ready | Community device reports welcome |
| LG webOS | `webOS TV 24 Simulator` (`1920x1080`, `webOS 24`) | Self-contained `.ipk` (`scripts/webos/package-ipk.py`) | Yes | Pending physical TV | Yes | Verified layout, TV Guide, Settings, and ~55 MB RAM in webOS TV 24 Simulator; physical LG TV reports welcome (Dev Mode + `@webos-tools/cli`, no root) |

## Testing Checklist for Contributors

When submitting a device report, note:

- Brand, model, and OS/firmware version
- Method used (browser URL, sideloaded `.apk` / `.ipk` / `.wgt`, or Roku `.zip`)
- Whether Arrow keys, OK/Enter, and Back/Escape navigate cleanly
- Whether HLS playback starts smoothly and returns cleanly on Back
- Whether HTTP 401/403/451 or DRM errors stop playback immediately
