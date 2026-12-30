# LG webOS TV Package (`free-your-tv`)

Self-contained LG webOS `.ipk` packaging for **free-your-tv** (no root required).

## Contents

- `appinfo.json`: webOS hosted/local web application manifest (`com.bwillou1.freeyourtv`, `disableBackHistoryAPI: true`, `handlesRelaunch: true`).
- `js/webos-keys.js`: ES5 remote control bridge mapping LG Back (`461`), media transport, and channel keys to standard keyboard events.
- `icon.png` (80x80) and `largeIcon.png` (130x130): Launcher icons.

## Build and Stage Locally

```sh
python3 scripts/webos/package-ipk.py --build
```

This compiles `dist/`, merges `packaging/webos/`, verifies zero hardcoded stream URLs, prepares `dist-webos/staging/`, and packages `dist-webos/com.bwillou1.freeyourtv_1.0.1_all.ipk` when `ares-package` (`@webos-tools/cli`) is installed.

## Test in webOS TV 24 Simulator

1. Open **webOS TV 24 Simulator**.
2. Click **App** -> **Load** (or pass `--app` / select the staged folder) and point it to `dist-webos/staging/`.
3. Test D-Pad arrows, Enter, Back (`Escape` / `461`), TV Guide, and Settings.

## Manual Install on a Physical LG TV (No AI, No Terminal, No Root)

1. On your LG TV, open **LG Content Store**, sign in with a free LG account, install **Developer Mode**, turn **Dev Mode Status** ON (TV reboots), reopen **Developer Mode**, turn **Key Server** ON, and note the TV IP and 6-character Passphrase.
2. Download the latest `free-your-tv-webos-*.ipk` from [GitHub Releases](https://github.com/Bwillou1/free-your-tv/releases/latest).
3. Download and open **webOS Dev Manager** (`.dmg` for macOS, `.exe`/`.msi` for Windows, `.AppImage`/`.deb` for Linux) from [webosbrew/dev-manager-desktop/releases](https://github.com/webosbrew/dev-manager-desktop/releases).
4. Click **Add Device**, enter your TV IP and Passphrase, then click **Install App** (or drag and drop the `.ipk` file).

> **Note:** LG's Developer Mode session expires after 1,000 hours (~41 days). Open the Developer Mode app on the TV and click **Extend** to reset the timer.

## Install via CLI (`ares-cli`)

1. On your LG TV, open the **LG Content Store**, sign in with a free LG account, install **Developer Mode**, turn **Dev Mode Status** and **Key Server** ON, and note the passphrase.
2. Install LG's official CLI tools:
   ```sh
   npm install -g @webos-tools/cli
   ```
3. Register your TV once:
   ```sh
   ares-setup-device
   ares-novacom --device <TV_NAME> --getkey
   ```
4. Install and launch:
   ```sh
   ares-install --device <TV_NAME> dist-webos/com.bwillou1.freeyourtv_1.0.1_all.ipk
   ares-launch --device <TV_NAME> com.bwillou1.freeyourtv
   ```

> **Note:** LG's Developer Mode session expires after 1,000 hours (~41 days). Open the Developer Mode app on the TV and click **Extend** to reset the timer.
