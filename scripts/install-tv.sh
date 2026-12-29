#!/usr/bin/env bash
# FreeYourTV: Charm.land-styled interactive TV installer (no AI required).
# Uses `gum` (https://charm.land/gum) when available, with a built-in
# ANSI rounded-border fallback so it works out of the box anywhere.

set -euo pipefail

APP_NAME="FreeYourTV"
ANDROID_PKG="io.github.bwillou1.freeyourtv"
ANDROID_ACTIVITY=".MainActivity"
GITHUB_REPO="Bwillou1/free-your-tv"
RELEASE_TAG="${FREEYOURTV_VERSION:-latest}"
LOCAL_APK="$(cd "$(dirname "$0")/.." && pwd)/dist-android/FreeYourTV.apk"
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

# Charm-inspired palette (purple, pink, mint, soft slate)
C_RESET='\033[0m'
C_BOLD='\033[1m'
C_DIM='\033[2m'
C_PURPLE='\033[38;5;141m'
C_PINK='\033[38;5;212m'
C_MINT='\033[38;5;114m'
C_AMBER='\033[38;5;221m'
C_RED='\033[38;5;203m'

HAS_GUM=0
if command -v gum >/dev/null 2>&1; then
  HAS_GUM=1
fi

banner() {
  clear 2>/dev/null || true
  if [ "$HAS_GUM" -eq 1 ]; then
    gum style \
      --border rounded \
      --border-foreground 141 \
      --padding "1 3" \
      --margin "1 0" \
      --bold \
      --foreground 255 \
      "FreeYourTV  ·  Living Room Installer" \
      "$(gum style --foreground 212 --faint 'Charm-style CLI  ·  No AI required  ·  Android TV / Google TV / Fire TV')"
  else
    printf "\n"
    printf "${C_PURPLE}╭────────────────────────────────────────────────────────────────╮${C_RESET}\n"
    printf "${C_PURPLE}│${C_RESET}  ${C_BOLD}FreeYourTV${C_RESET}  ·  Living Room Installer                          ${C_PURPLE}│${C_RESET}\n"
    printf "${C_PURPLE}│${C_RESET}  ${C_PINK}Charm-style CLI${C_RESET}  ${C_DIM}·  No AI required  ·  Android / Fire / TV${C_RESET}      ${C_PURPLE}│${C_RESET}\n"
    printf "${C_PURPLE}╰────────────────────────────────────────────────────────────────╯${C_RESET}\n\n"
  fi
}

info()    { printf "  ${C_PURPLE}●${C_RESET} %s\n" "$1"; }
success() { printf "  ${C_MINT}✓${C_RESET} %s\n" "$1"; }
warn()    { printf "  ${C_AMBER}!${C_RESET} %s\n" "$1"; }
fail()    { printf "  ${C_RED}✗${C_RESET} %s\n" "$1"; }

choose_option() {
  local prompt="$1"
  shift
  if [ "$HAS_GUM" -eq 1 ]; then
    gum choose --header "$prompt" --cursor.foreground 212 --selected.foreground 141 "$@"
    return
  fi

  printf "${C_BOLD}%s${C_RESET}\n" "$prompt" >&2
  local i=1
  for opt in "$@"; do
    printf "  ${C_PURPLE}%d)${C_RESET} %s\n" "$i" "$opt" >&2
    i=$((i + 1))
  done
  local choice=""
  while true; do
    printf "${C_PINK}›${C_RESET} Choose [1-%d]: " "$#" >&2
    read -r choice
    if [[ "$choice" =~ ^[0-9]+$ ]] && [ "$choice" -ge 1 ] && [ "$choice" -le "$#" ]; then
      local idx=1
      for opt in "$@"; do
        if [ "$idx" -eq "$choice" ]; then
          printf "%s\n" "$opt"
          return
        fi
        idx=$((idx + 1))
      done
    fi
    printf "  ${C_AMBER}Please enter a number between 1 and %d.${C_RESET}\n" "$#" >&2
  done
}

ask_input() {
  local prompt="$1"
  local placeholder="${2:-}"
  if [ "$HAS_GUM" -eq 1 ]; then
    gum input --header "$prompt" --placeholder "$placeholder" --prompt "› " --prompt.foreground 212
    return
  fi
  local value=""
  if [ -n "$placeholder" ]; then
    printf "${C_BOLD}%s${C_RESET} ${C_DIM}(%s)${C_RESET}\n" "$prompt" "$placeholder" >&2
  else
    printf "${C_BOLD}%s${C_RESET}\n" "$prompt" >&2
  fi
  printf "${C_PINK}›${C_RESET} " >&2
  read -r value
  printf "%s\n" "$value"
}

confirm_yes() {
  local prompt="$1"
  if [ "$HAS_GUM" -eq 1 ]; then
    gum confirm "$prompt" --prompt.foreground 141 --selected.background 141
    return
  fi
  local ans=""
  printf "${C_BOLD}%s${C_RESET} ${C_DIM}[Y/n]${C_RESET} " "$prompt" >&2
  read -r ans
  [[ -z "$ans" || "$ans" =~ ^[YyOo] ]]
}

run_with_spinner() {
  local title="$1"
  shift
  if [ "$HAS_GUM" -eq 1 ]; then
    gum spin --spinner dot --spinner.foreground 212 --title "$title" -- "$@"
  else
    info "$title"
    "$@"
  fi
}

find_adb() {
  if command -v adb >/dev/null 2>&1; then
    command -v adb
    return 0
  fi
  local candidates=(
    "$HOME/Library/Android/sdk/platform-tools/adb"
    "$HOME/Android/Sdk/platform-tools/adb"
    "/opt/homebrew/bin/adb"
    "/usr/local/bin/adb"
  )
  for c in "${candidates[@]}"; do
    if [ -x "$c" ]; then
      printf "%s\n" "$c"
      return 0
    fi
  done
  return 1
}

download_latest_apk() {
  local out_path="$1"
  local url=""
  if command -v python3 >/dev/null 2>&1; then
    url="$(python3 - "$GITHUB_REPO" "$RELEASE_TAG" <<'PY'
import json, sys, urllib.request
repo, tag = sys.argv[1], sys.argv[2]
api = f"https://api.github.com/repos/{repo}/releases/latest" if tag == "latest" else f"https://api.github.com/repos/{repo}/releases/tags/{tag}"
req = urllib.request.Request(api, headers={"Accept": "application/vnd.github+json", "User-Agent": "free-your-tv-cli"})
with urllib.request.urlopen(req, timeout=15) as r:
    data = json.loads(r.read().decode("utf-8"))
for asset in data.get("assets", []):
    name = asset.get("name", "")
    if name.endswith(".apk") and "android" in name.lower():
        print(asset["browser_download_url"])
        break
PY
)"
  fi
  if [ -z "$url" ]; then
    url="https://github.com/${GITHUB_REPO}/releases/latest/download/free-your-tv-android-tv-v1.0.1.apk"
  fi
  curl -fSL --progress-bar "$url" -o "$out_path"
}

install_android_tv() {
  local adb_bin=""
  if ! adb_bin="$(find_adb)"; then
    fail "adb (Android Platform Tools) was not found."
    warn "Install it with: brew install android-platform-tools (macOS) or apt install adb (Linux)."
    exit 1
  fi
  success "Found adb: $adb_bin"

  printf "\n"
  local connected=()
  while IFS= read -r line; do
    if [[ "$line" =~ ^([^[:space:]]+)[[:space:]]+device([[:space:]]|$) ]]; then
      connected+=("${BASH_REMATCH[1]}")
    fi
  done < <("$adb_bin" devices 2>/dev/null || true)

  local target=""
  if [ "${#connected[@]}" -gt 0 ]; then
    info "Detected ${#connected[@]} connected device(s)."
    local opts=("${connected[@]}" "Connect a new TV by IP (TCP/IP :5555)" "Pair a new Android 11+ TV wirelessly")
    local pick
    pick="$(choose_option "Select your Android TV / Google TV / Fire TV:" "${opts[@]}")"
    if [ "$pick" = "Connect a new TV by IP (TCP/IP :5555)" ]; then
      local ip
      ip="$(ask_input "Enter TV IP address" "e.g. 192.168.0.50")"
      [[ "$ip" != *:* ]] && ip="${ip}:5555"
      run_with_spinner "Connecting to $ip..." "$adb_bin" connect "$ip"
      target="$ip"
    elif [ "$pick" = "Pair a new Android 11+ TV wirelessly" ]; then
      local pair_addr pair_code conn_addr
      pair_addr="$(ask_input "Pairing IP:PORT shown on TV" "e.g. 192.168.0.50:37123")"
      pair_code="$(ask_input "6-digit pairing code shown on TV" "e.g. 123456")"
      run_with_spinner "Pairing with $pair_addr..." "$adb_bin" pair "$pair_addr" "$pair_code"
      conn_addr="$(ask_input "Connection IP:PORT shown on TV" "e.g. 192.168.0.50:5555")"
      [[ "$conn_addr" != *:* ]] && conn_addr="${conn_addr}:5555"
      run_with_spinner "Connecting to $conn_addr..." "$adb_bin" connect "$conn_addr"
      target="$conn_addr"
    else
      target="$pick"
    fi
  else
    info "No TV connected to adb yet."
    info "On your TV: Settings > System > Developer options > Enable USB/Wireless debugging."
    local mode
    mode="$(choose_option "How do you want to connect?" \
      "Connect by IP (Fire TV / Android TV :5555)" \
      "Wireless Pairing (Android 11+ / Google TV)")"
    if [[ "$mode" == Wireless* ]]; then
      local pair_addr pair_code conn_addr
      pair_addr="$(ask_input "Pairing IP:PORT shown on TV" "e.g. 192.168.0.50:37123")"
      pair_code="$(ask_input "6-digit pairing code shown on TV" "e.g. 123456")"
      run_with_spinner "Pairing with $pair_addr..." "$adb_bin" pair "$pair_addr" "$pair_code"
      conn_addr="$(ask_input "Connection IP:PORT shown on TV" "e.g. 192.168.0.50:5555")"
      [[ "$conn_addr" != *:* ]] && conn_addr="${conn_addr}:5555"
      run_with_spinner "Connecting to $conn_addr..." "$adb_bin" connect "$conn_addr"
      target="$conn_addr"
    else
      local ip
      ip="$(ask_input "Enter TV IP address" "e.g. 192.168.0.50")"
      [[ "$ip" != *:* ]] && ip="${ip}:5555"
      run_with_spinner "Connecting to $ip..." "$adb_bin" connect "$ip"
      target="$ip"
    fi
  fi

  local apk_path=""
  local cleanup_apk=0
  if [ -f "$LOCAL_APK" ]; then
    local src
    src="$(choose_option "Which APK should be installed?" \
      "Download latest release from GitHub" \
      "Use local build ($LOCAL_APK)")"
    if [[ "$src" == Use* ]]; then
      apk_path="$LOCAL_APK"
    fi
  fi

  if [ -z "$apk_path" ]; then
    apk_path="$(mktemp /tmp/freeyourtv-XXXXXX.apk)"
    cleanup_apk=1
    info "Downloading latest FreeYourTV APK from GitHub..."
    download_latest_apk "$apk_path"
    success "APK downloaded."
  fi

  printf "\n"
  run_with_spinner "Installing FreeYourTV on $target (keeping settings)..." \
    "$adb_bin" -s "$target" install -r "$apk_path"
  success "Installed $ANDROID_PKG on $target"

  if [ "$cleanup_apk" -eq 1 ]; then
    rm -f "$apk_path"
  fi

  if confirm_yes "Launch FreeYourTV on the TV now?"; then
    run_with_spinner "Launching FreeYourTV..." \
      "$adb_bin" -s "$target" shell am start -n "${ANDROID_PKG}/${ANDROID_ACTIVITY}" >/dev/null
    success "FreeYourTV is now running on your TV!"
  fi
}

diagnose_all() {
  printf "\n"
  local adb_bin=""
  if adb_bin="$(find_adb)"; then
    success "adb: $adb_bin"
    "$adb_bin" devices -l
  else
    warn "adb not installed (Android TV / Google TV / Fire TV)"
  fi
  if [ "$HAS_GUM" -eq 1 ]; then
    success "gum: installed (full Charm UI enabled)"
  else
    info "gum not installed (using built-in Charm ANSI fallback; optional: brew install gum)"
  fi
}

main() {
  if [ "${1:-}" = "--check" ]; then
    diagnose_all
    exit 0
  fi

  banner
  if [ "$HAS_GUM" -eq 0 ]; then
    info "Tip: install https://charm.land/gum for arrow-key menus (brew install gum)"
    printf "\n"
  fi

  local action
  action="$(choose_option "What do you want to do?" \
    "Install / Update on Android TV / Google TV / Fire TV" \
    "Install / Update on Roku (runs install-roku.py)" \
    "Diagnose Samsung Tizen TV" \
    "Check connected devices & tools" \
    "Quit")"

  case "$action" in
    "Install / Update on Android TV / Google TV / Fire TV")
      install_android_tv
      ;;
    "Install / Update on Roku (runs install-roku.py)")
      python3 "$ROOT_DIR/scripts/install-roku.py"
      ;;
    "Diagnose Samsung Tizen TV")
      python3 "$ROOT_DIR/scripts/tizen/diagnose.py"
      ;;
    "Check connected devices & tools")
      diagnose_all
      ;;
    *)
      info "Bye!"
      ;;
  esac
}

main "$@"
