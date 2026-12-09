#!/data/data/com.termux/files/usr/bin/bash
#
# Balls of Neon — one-shot Termux setup for an Android phone.
#
#   bash scripts/termux-setup.sh
#
# Installs node + ffmpeg, the app's dependencies, checks everything, and tells
# you how to start it. Safe to re-run.

set -u
BOLD="$(printf '\033[1m')"; GREEN="$(printf '\033[32m')"; RED="$(printf '\033[31m')"
YELLOW="$(printf '\033[33m')"; DIM="$(printf '\033[2m')"; OFF="$(printf '\033[0m')"

say()  { printf '%s\n' "$1"; }
ok()   { printf '  %s✓%s %s\n' "$GREEN" "$OFF" "$1"; }
warn() { printf '  %s!%s %s\n' "$YELLOW" "$OFF" "$1"; }
die()  { printf '\n%s✗ %s%s\n\n' "$RED" "$1" "$OFF"; exit 1; }

say ""
say "${BOLD}Balls of Neon — Termux setup${OFF}"
say "${DIM}This will install what the app needs. It takes a few minutes.${OFF}"
say ""

# ---------------------------------------------------------------- environment
if [ -z "${PREFIX:-}" ] || [ ! -d "/data/data/com.termux" ]; then
  die "This script is for Termux on Android. Run it inside the Termux app."
fi

case "$(uname -m)" in
  aarch64|arm64) ARCH="arm64" ;;
  armv7l|armv8l) ARCH="armv7" ;;
  *) ARCH="unknown" ;;
esac
if [ "$ARCH" = "armv7" ]; then
  die "32-bit Android is not supported: the canvas library only ships an arm64 build.
  On a 32-bit device, use the option of rendering on a computer instead."
fi

# ---------------------------------------------------------------- packages
say "${BOLD}1. Installing packages${OFF}"
say "${DIM}   node, ffmpeg, git. Answer 'y' if prompted.${OFF}"
if ! pkg install -y nodejs-lts ffmpeg git 2>/dev/null; then
  # some Termux mirrors don't carry nodejs-lts; fall back to nodejs
  warn "nodejs-lts unavailable, trying nodejs"
  pkg install -y nodejs ffmpeg git || die "pkg install failed. Try: termux-change-repo, then re-run."
fi
command -v node >/dev/null || die "node did not install"
command -v ffmpeg >/dev/null || die "ffmpeg did not install"
ok "node $(node -v)"
ok "ffmpeg $(ffmpeg -version 2>/dev/null | head -1 | cut -d' ' -f3)"

NODE_MAJOR="$(node -v | tr -d 'v' | cut -d. -f1)"
if [ "$NODE_MAJOR" -lt 18 ]; then
  die "Node $NODE_MAJOR is too old — the app needs 18 or newer. Run: pkg upgrade"
fi

# ---------------------------------------------------------------- project deps
say ""
say "${BOLD}2. Installing app dependencies${OFF}"
cd "$(dirname "$0")/.." || die "Could not find the project folder"
APP_DIR="$(pwd)"
say "${DIM}   ${APP_DIR}${OFF}"

# The android-arm64 canvas build is a prebuilt binary, so no compiler is needed.
# Keep the install lean and quiet on a phone connection.
if ! npm install --no-audit --no-fund --omit=dev --loglevel=error; then
  warn "first attempt failed — clearing the npm cache and retrying"
  npm cache clean --force >/dev/null 2>&1
  rm -rf node_modules package-lock.json
  npm install --no-audit --no-fund --omit=dev --loglevel=error || die "npm install failed"
fi
ok "dependencies installed"

# confirm the native canvas binary actually loaded on this device
if node -e "require('@napi-rs/canvas')" 2>/dev/null; then
  ok "canvas (Skia) loaded"
else
  warn "canvas did not load. Try: pkg install build-essential python binutils, then re-run."
fi

# ---------------------------------------------------------------- preflight
say ""
say "${BOLD}3. Checking the install${OFF}"
if node scripts/doctor.js; then
  :
else
  warn "doctor reported problems — see the messages above"
fi

# ---------------------------------------------------------------- done
say "${BOLD}Ready.${OFF} Two ways to use it:"
say ""
say "  ${GREEN}A. In Termux only (no home-screen icon)${OFF}"
say "     cd ${APP_DIR}"
say "     npm start"
say "     ${DIM}then open http://localhost:3000 in your phone browser${OFF}"
say "     ${DIM}keep Termux in the foreground — Android stops background processes${OFF}"
say ""
say "  ${GREEN}B. As an app icon${OFF}"
say "     pkg install termux-api"
say "     termux-wake-lock          ${DIM}# stop Android killing the server${OFF}"
say "     npm start"
say ""
say "  Export tip: choose the ${BOLD}Mobile${OFF} preset first (it's much faster on a phone),"
say "  then ${BOLD}Draft${OFF} or ${BOLD}1080×1920${OFF} once you know the video looks right."
say ""
say "  ${DIM}Files land in ${APP_DIR}/media/ — to copy them to your gallery:${OFF}"
say "  ${DIM}termux-setup-storage${OFF}"
say "  ${DIM}cp media/*.mp4 ~/storage/shared/Movies/${OFF}"
say ""
