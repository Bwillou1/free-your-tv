# Android TV / Fire TV Thin Shell

This folder provides the minimal Leanback launcher manifest and full-screen `WebView` activity for running `free-your-tv` on Android TV, Google TV, and Fire TV devices.

## How Auto-Updates Work

`MainActivity.kt` loads:

`https://bwillou1.github.io/free-your-tv/app/?platform=androidtv`

Any push to `main` deploys to GitHub Pages and is picked up on the next app launch without rebuilding the APK.

## Build Steps

1. Create a standard Android Studio project (Empty Activity, Kotlin, package `io.github.bwillou1.freeyourtv`, minimum SDK 24).
2. Replace `app/src/main/AndroidManifest.xml` and `app/src/main/java/io/github/bwillou1/freeyourtv/MainActivity.kt` with the files from this folder.
3. Add a Leanback banner (`320x180` drawable `@drawable/tv_banner`) and launcher icon (`@mipmap/ic_launcher`).
4. Build the debug or release APK locally and sideload via ADB:

```bash
adb connect <tv-ip>:5555
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Note: Do not commit compiled `.apk` binaries to this repository.
