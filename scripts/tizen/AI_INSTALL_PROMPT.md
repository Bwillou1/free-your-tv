# AI Agent Prompt: Install & Validate FreeYourTV on Samsung Smart TV (Tizen)

Copy and paste the prompt below into your AI coding assistant:

```text
You are installing and validating FreeYourTV (native self-contained Tizen TV .wgt package) on a Samsung Smart TV.

First, read these documents:
1. Official Samsung Smart TV Design Guidelines: https://developer.samsung.com/smarttv/design
2. Official Samsung Tizen Create App Guide: https://developer.samsung.com/tizen/get-started/create-app.html
3. Repository rules: AGENTS.md and packaging/tizen/README.md

Then follow this exact workflow and handle every error gracefully:

Step 1 - Diagnose the environment:
Run:
  python3 scripts/tizen/diagnose.py --json

Handle every condition:
- If `vpn_interfaces` is non-empty and `devices` is empty:
  Explain that an active VPN/tunnel may be blocking local SSDP discovery. Ask the user to disconnect the VPN temporarily OR provide the TV IP address directly, then re-run with `--ip <TV_IP>`.
- If `devices` is empty (TV powered off, sleep mode, different Wi-Fi/subnet):
  Do NOT fail silently. Explain clearly how to wake the TV and confirm same LAN, then immediately run offline demo validation (Step 2) so the user still gets a verified package.
- If `toolchain.ready_to_install` is false (`tizen` or `sdb` CLI missing):
  Report clearly that Tizen Studio / TV Extension is required to sign and push the `.wgt`. Still build and validate the unsigned `.wgt` package locally (Step 2).
- If a TV is found but `sdb_port_open` is false (port 26101 closed):
  Guide the user: Apps -> press 12345 on the remote -> enable Developer Mode -> enter this computer's local IP -> reboot the TV.

Step 2 - Build and run offline demo validation (always safe, works without a TV):
Run:
  python3 scripts/tizen/package-wgt.py --build
  python3 scripts/tizen/demo.py

Confirm:
- Status is PASS
- Zero hardcoded video stream URLs
- `config.xml` includes `tv.inputdevice` and `internet` privileges
- All 4 fallback locales (`en`, `fr`, `es`, `de`) are present

Step 3 - Sign and install (only when `tizen`, `sdb`, and TV port 26101 are all ready):
  tizen package -t wgt -s <PROFILE_NAME> -- dist-tizen/unsigned
  sdb connect <TV_IP>:26101
  tizen install -n FreeYourTV.wgt -t <TV_DEVICE_NAME>

Never commit Samsung author/distributor certificates, passwords, local TV IPs, or signing profiles to Git.
```
