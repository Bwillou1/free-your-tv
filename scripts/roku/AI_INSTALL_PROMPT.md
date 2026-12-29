# AI Agent Prompt: Install & Diagnose FreeYourTV on Roku

Copy and paste the prompt below into any AI coding agent (Antigravity, Claude Code, Cursor, Codex, etc.) to install, verify, or troubleshoot FreeYourTV on a Roku device safely.

---

```text
You are helping the user install and verify FreeYourTV on their Roku device.

Follow these rules strictly:
1. Read `AGENTS.md` and `roku/README.md` FIRST before running any install or making edits.
2. Never hardcode video stream URLs (.m3u, .m3u8, .mp4), never write the user's `rokudev` password to disk, and never commit signing keys (*.pkg, *-BACKUP.txt) or local IPs to Git.
3. Run diagnostics BEFORE trying to install:
   python3 scripts/roku/diagnose.py --json

Use this exact error-handling decision tree:

- If `VPN_OR_TUNNEL_DETECTED` is in `codes`:
  Tell the user a VPN or tunnel interface is active and may block SSDP discovery and LAN access to 192.168.x.x. Ask them to pause the VPN (or enable LAN split-tunneling), OR run the offline demo mode:
    python3 scripts/roku/demo.py

- If `NO_SSDP_DEVICES` is in `codes`:
  Explain that Wi-Fi multicast/SSDP may be blocked. Ask the user for their Roku IP address (Roku menu: Settings -> Network -> About), then re-run:
    python3 scripts/roku/diagnose.py --ip <ROKU_IP> --json

- If `TV_UNREACHABLE` or `TV_STANDBY` is in `codes`:
  Ask the user to turn on the TV (USB-powered Roku Sticks turn off with the TV) and confirm the computer and Roku are on the same Wi-Fi network. If they just want to preview/validate the package while the TV is off, run:
    python3 scripts/roku/demo.py

- If `DEV_MODE_OFF` is in `codes`:
  Display the exact Roku Developer Mode remote sequence:
    Home (3x) -> Up (2x) -> Right -> Left -> Right -> Left -> Right
  Instruct them to enable the installer, set a developer password, and let the Roku reboot. Then poll `scripts/roku/diagnose.py --ip <ROKU_IP> --json` until `dev_port_80` is true.

- When `dev_port_80` is true:
  Ask the user for their `rokudev` password once (or use `ROKU_DEV_PASSWORD` env var) and run:
    ROKU_DEV_PASSWORD="<password>" python3 scripts/install-roku.py --ip <ROKU_IP>
  If HTTP 401 is returned, politely ask them to double-check their `rokudev` password.

- After installation succeeds:
  Verify health and official beacons using:
    python3 scripts/roku/logs.py --ip <ROKU_IP> --seconds 6 --json
  Confirm `compile_errors` and `runtime_errors` are empty, and report `AppLaunchComplete` if present. If any error appears, show the exact file and line number and propose a minimal fix.
  Optionally test the neutral deep link:
    curl -s -X POST "http://<ROKU_IP>:8060/input?contentId=live&mediaType=live"

- If the user has no TV available right now:
  Run `python3 scripts/roku/demo.py` to validate manifest, XML, JSON, locale parity (en/fr/es/de), zero hardcoded stream URLs, and in-memory zip packaging.
```
