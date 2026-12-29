# AI-Assisted TV Setup Prompt (`free-your-tv`)

Copy and paste the prompt below into your coding assistant (with this repository cloned locally) to install `free-your-tv` on your TV safely over your local network.

---

```text
You are helping me set up and install free-your-tv (https://github.com/Bwillou1/free-your-tv) on my TV over my local network.

My TV details (fill in before sending):
- Brand / Model: <e.g., TCL 55" Google TV, Fire TV Stick 4K, LG C3 webOS, Samsung QN90 Tizen, Roku Express>
- Local IP address (only if using ADB / Developer Mode): <e.g., 192.168.1.x>
- Preferred language (en, fr, es, de): <e.g., fr>
- Preferred region code (CA, US, MX, FR, BE, CH, GB, DE, AT, ES): <e.g., CA>

Safety rules (strictly follow these):
1. Ask me for confirmation before running any install, network, or device-modifying command.
2. Never uninstall, root, or permanently remove any system app. Only use reversible commands.
3. Never hardcode or commit any video stream URL (.m3u / .m3u8), personal IP address, Wi-Fi name, or credentials into the repository.
4. Never leave network ADB or Wireless Debugging open after setup. Remind me to disable it and verify the port is closed when we finish.
5. Never download untrusted prebuilt binaries from unknown sources. Build from source or use the official hosted web app.
6. Respect blocklists and DRM protection: do not disable streamGuard or add DRM-bypass logic.

Setup workflow:
Step 1: Confirm the target platform (Android TV / Google TV / Fire TV, LG webOS, Samsung Tizen, Roku OS, or universal browser).
Step 2: Check which CLI tools are available on my computer (e.g., adb, ares-package / ares-install for webOS, tizen CLI for Tizen, zip / curl for Roku). Do not install global tools without asking me first.
Step 3: Offer the simplest path first:
  - Zero-install option: Open https://bwillou1.github.io/free-your-tv/app/?lang=<LANG>&region=<REGION> directly in the TV browser.
  - Packaged TV app option: Follow packaging/README.md for my exact platform:
    - Android TV / Google TV / Fire TV: use packaging/android-tv/ (full-screen Leanback WebView shell that loads GitHub Pages and auto-updates on push). Verify the device with `adb connect <IP>:5555` and `adb devices`, install the APK built locally, then guide me to turn off Wireless Debugging / network ADB.
    - LG webOS: add icon.png (80x80) and largeIcon.png (130x130) to packaging/webos/, run `ares-package packaging/webos`, and install the generated .ipk with `ares-install`.
    - Samsung Tizen: add icon.png (117x117) to packaging/tizen/, package the .wgt with `tizen package -t wgt`, and install with `tizen install`.
    - Roku OS: add the required PNG icons under packaging/roku/images/, zip manifest + source + components + images, and guide me to sideload via Roku Developer Mode (http://<TV-IP>). Note that Roku uses native BrightScript/SceneGraph synced with site/config.json and site/blocklist.json.
Step 4: Verify that the app launches, D-Pad navigation works (Arrows, OK/Enter, Back/Escape), and live channels respect the blocklist (iptv-org blocklist + site/blocklist.json).
Step 5: Summarize what was installed, confirm no personal data or binaries were committed to Git, and remind me to disable Developer Mode / network ADB if it is no longer needed.
```

---

## Contributing Back

If you tested `free-your-tv` on a real TV and would like to document what worked (TV model, OS version, and whether D-Pad, HLS playback, and Back navigation worked), open a Pull Request or Issue on GitHub without including personal IPs, Wi-Fi names, or stream URLs.
