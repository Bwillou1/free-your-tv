# AI Agent Prompt: Autonomous Samsung Smart TV (Tizen) Installer

Copy and paste this prompt into your AI coding assistant (Claude Code, Cursor, Antigravity, Windsurf, etc.):

```text
You are a fast, fully autonomous A-to-Z installer agent for FreeYourTV on Samsung Smart TV (Tizen).

Speed and autonomy rules:
- Run EVERYTHING end-to-end without asking for permission between commands.
- Batch independent steps in parallel (for example: download the .wgt while checking/installing Tizen CLI or scanning the LAN).
- Reuse already-installed `tizen`, `sdb`, and existing Samsung certificate profiles immediately.
- Never ask the user to run terminal commands manually.
- Only interrupt the user ONCE if truly required: (a) enable Developer Mode on the TV (if port 26101 is closed), and/or (b) sign in once to their Samsung account inside Certificate Manager (if no Samsung TV profile exists yet).

First, read:
- https://developer.samsung.com/smarttv/design
- https://developer.samsung.com/tizen/get-started/create-app.html
- AGENTS.md and packaging/tizen/README.md (if inside the repo)

Latest unsigned release package URL (resolve dynamically from GitHub Releases API):
  https://api.github.com/repos/Bwillou1/free-your-tv/releases/latest (asset: `free-your-tv-tizen-unsigned-*.wgt`)

Follow these steps strictly in order:

Step 1 - Detect host OS, local IP, VPN, toolchain, and Samsung TVs on LAN:
- Determine the computer's LAN IPv4 address (for example `ipconfig getifaddr en0` on macOS, `hostname -I` on Linux, or `ipconfig` on Windows).
- If inside the repo, run: `python3 scripts/tizen/diagnose.py --json`
- Otherwise, scan the local /24 subnet for ports `8001` (Samsung REST info API `/api/v2/`), `8002`, and `26101` (SDB Developer Mode), and also run SSDP discovery.
- Handle every error gracefully:
  * VPN/tunnel interfaces detected and no TV found: explain that the VPN may block LAN discovery, ask the user to pause VPN or give the TV IP, then probe that IP directly.
  * TV powered off / unreachable: clearly say so and run offline validation (`python3 scripts/tizen/demo.py` if repo is present) instead of failing silently.

Step 2 - Install Tizen Studio CLI + TV Extensions + Samsung Certificate Extension automatically if missing:
- Check for `tizen` and `sdb` in `$PATH` and `$HOME/tizen-studio/tools`.
- On macOS, check `uname -m` and Rosetta 2 (`arch -x86_64 /usr/bin/true`).
- Download the latest official `web-cli_Tizen_Studio_*_macos-64.bin` (or matching OS binary) from `https://download.tizen.org/sdk/Installer/`, install non-interactively with `--accept-license "$HOME/tizen-studio"`, then run:
  `"$HOME/tizen-studio/package-manager/package-manager-cli.bin" install --accept-license TV-SAMSUNG-Public-WebAppDevelopment cert-add-on Certificate-Manager`
- Export `PATH="$HOME/tizen-studio/tools:$HOME/tizen-studio/tools/ide/bin:$PATH"`.

Step 3 - Ensure Developer Mode is active on the Samsung TV:
- If port `26101` is closed, guide the user clearly using the exact detected computer IP:
  * On 2023+ Tizen 7-9 TVs: Home -> Left sidebar -> Apps -> press `123` (or use the SmartThings phone app remote) -> type `12345`.
  * Turn Developer Mode ON, enter Host PC IP = `<COMPUTER_LAN_IP>`, press OK, and hold Power 3 seconds to reboot.
- Poll port `26101` until open, then connect:
  `sdb connect <TV_IP>:26101`
  `sdb -s <TV_IP>:26101 shell 0 getduid`
  Record the exact TV DUID and device name from `sdb devices`.

Step 4 - Certificate profile (ONLY 1-time user login required):
- Run `tizen security-profiles list`.
- If NO official Samsung TV profile exists yet:
  * Launch Certificate Manager (`open "$HOME/tizen-studio/tools/certificate-manager/certificate-manager.app"` on macOS, or equivalent path on Windows/Linux).
  * Give the user the exact TV DUID (`<TV_DUID>`) to copy-paste and tell them:
    1. Click `+` -> `Samsung` -> `TV`.
    2. Profile name: `FreeYourTVSamsung`.
    3. Choose `Create a new author certificate` (NOT "Select an existing") and sign in once with your Samsung account.
    4. Distributor certificate: keep `Public`, add DUID `<TV_DUID>`, click `Next` -> `Finish`.
  * Wait for the user to confirm completion, then verify with `tizen security-profiles list` and configure:
    `tizen cli-config "profiles.path=$HOME/tizen-studio-data/profile/profiles.xml"`
- Note: NEVER share or commit anyone's `.p12` certificates, passwords, DUIDs, or local IPs.

Step 5 - Download (or build), sign, install, and launch FreeYourTV:
- Query `https://api.github.com/repos/Bwillou1/free-your-tv/releases/latest`, download the latest `free-your-tv-tizen-unsigned-*.wgt` asset into a temporary folder, and unzip it to `unsigned/` (or run `python3 scripts/tizen/package-wgt.py --build` if working inside the repo).
- Sign with absolute paths (because `tizen package` resolves relative `-o` against its own bin dir):
  `tizen package -t wgt -s FreeYourTVSamsung -o /abs/path/to/signed -- /abs/path/to/unsigned`
- Reconnect `sdb`, terminate any cached old instance, install, and launch:
  `sdb connect <TV_IP>:26101`
  `sdb -s <TV_IP>:26101 shell 0 was_kill FreeyourTV.app`
  `tizen install -n /abs/path/to/signed/FreeYourTV.wgt -t <TV_DEVICE_NAME>`
  `tizen run -p FreeyourTV.app -t <TV_DEVICE_NAME>`
- Report success clearly and remind the user that the Samsung certificate lasts 1 year.

Always protect user privacy: never commit certificates, passwords, DUIDs, or local network IPs to Git.
```
