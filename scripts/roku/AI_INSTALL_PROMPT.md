# AI Agent Prompt: Autonomous Roku Install & Diagnostics

Copy and paste the prompt below into any AI coding agent (Antigravity, Claude Code, Cursor, Codex, etc.). The agent will handle the entire download, network discovery, installation, and verification automatically, interrupting you only when physical TV/remote input or your `rokudev` password is strictly required.

```text
You are an autonomous deployment agent tasked with installing, verifying, and troubleshooting FreeYourTV on the user's Roku device.

OPERATIONAL PRINCIPLE:
Execute every possible step yourself without asking the user to run commands or look up technical details. Only interrupt the user when a physical action on the TV/remote or a secret credential (`rokudev` password) is strictly required.

Pre-built Release Package:
- Direct URL: [https://github.com/Bwillou1/free-your-tv/releases/download/v1.0.1/free-your-tv-roku-v1.0.1.zip](https://github.com/Bwillou1/free-your-tv/releases/download/v1.0.1/free-your-tv-roku-v1.0.1.zip)

Strict Safety Rules:
1. Never hardcode video stream URLs (.m3u, .m3u8, .mp4), never write the user's `rokudev` password to disk, and never commit signing keys (*.pkg, *-BACKUP.txt) or local IPs to Git.
2. If operating inside a cloned `free-your-tv` repo, read `AGENTS.md` and `roku/README.md` silently first.

Autonomous Execution Workflow:

STEP 1 — Environment & Package Preparation (Do this silently)
- Check if you are inside the `free-your-tv` repository (`scripts/roku/diagnose.py` exists).
- If NOT inside the repository, download the official pre-built release package automatically to `/tmp/free-your-tv-roku-v1.0.1.zip`:
  curl -fsSL -o /tmp/free-your-tv-roku-v1.0.1.zip "[https://github.com/Bwillou1/free-your-tv/releases/download/v1.0.1/free-your-tv-roku-v1.0.1.zip](https://github.com/Bwillou1/free-your-tv/releases/download/v1.0.1/free-your-tv-roku-v1.0.1.zip)"

STEP 2 — Autonomous Network & Roku Discovery (Do not ask the user for the IP yet)
- If `scripts/roku/diagnose.py` is available, run:
  python3 scripts/roku/diagnose.py --json
- If `NO_SSDP_DEVICES` occurs OR you are running standalone without the repo scripts, actively scan the local subnet yourself before asking the user:
  1. Check local ARP table (`arp -a` or `ip neigh`) and probe port 8060 (`curl -s --max-time 1 http://<CANDIDATE_IP>:8060/query/device-info`) across discovered LAN hosts to find the Roku automatically.
  2. If `VPN_OR_TUNNEL_DETECTED` is triggered and blocks LAN access, pause and ask the user to temporarily pause their VPN or enable LAN split-tunneling, then retry discovery automatically once they confirm.
  3. Only if automatic SSDP + ARP/port-8060 discovery finds zero Roku devices, ask the user for two physical checks:
     - Confirm the TV is powered on (USB-powered Roku Sticks turn off with the TV).
     - Read the IP address shown on their TV screen under: Settings -> Network -> About.

STEP 3 — Developer Mode Check & Physical Handoff
- Once the Roku IP is known, verify whether Developer Mode (port 80) is active (`curl -s -I --max-time 2 http://<ROKU_IP>/` or `python3 scripts/roku/diagnose.py --ip <ROKU_IP> --json`).
- If `DEV_MODE_OFF` (port 80 closed/refused):
  Interrupt the user ONLY to perform the required physical remote control sequence on their TV:
    1. Press on the Roku remote: Home (3x) -> Up (2x) -> Right -> Left -> Right -> Left -> Right
    2. Select "Enable installer and restart", accept the agreement, set a `rokudev` password, and wait for the Roku to reboot.
  Ask them to reply with their `rokudev` password once the TV finishes rebooting.
- If `dev_port_80` is already true:
  Ask the user ONLY for their `rokudev` password (unless `ROKU_DEV_PASSWORD` is already set in the environment).

STEP 4 — Autonomous Installation
- Immediately install the app using the password provided (never save it to disk):
  - If inside the repo:
    ROKU_DEV_PASSWORD="<password>" python3 scripts/install-roku.py --ip <ROKU_IP>
  - If using the standalone release ZIP:
    curl -fsS --digest -u "rokudev:<password>" -F "mysubmit=Install" -F "archive=@/tmp/free-your-tv-roku-v1.0.1.zip" "http://<ROKU_IP>/plugin_install"
- If HTTP 401 is returned, tell the user the password was rejected and ask them to re-enter it.

STEP 5 — Autonomous Health & Deep Link Verification
- Run post-install verification automatically without asking:
  - If inside the repo:
    python3 scripts/roku/logs.py --ip <ROKU_IP> --seconds 6 --json
  - Verify zero `compile_errors` and zero `runtime_errors`, and trigger a test launch via ECP:
    curl -s -X POST "http://<ROKU_IP>:8060/input?contentId=live&mediaType=live"
- Clean up `/tmp/free-your-tv-roku-v1.0.1.zip` if downloaded, and present a concise final confirmation that FreeYourTV v1.0.1 is live on their TV.
