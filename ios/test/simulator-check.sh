#!/usr/bin/env bash
# Simulator check for the Swim Meet Studio iPhone app (run by
# .github/workflows/ios-swimmeet.yml on GitHub's Mac). The test copy loads this
# commit's index.html from the build Mac (http://localhost:8000/), then made-up
# meet files are handed to it the way the Files app does, and the page's phone
# features (share, print, haptics, screen on) are tried. Writes
# build/ios/summary.txt and small screenshots (SHOT lines in the log).
# Usage: simulator-check.sh path/to/SwimMeetStudio.app
set -u
APP="$1"
OUT=build/ios
mkdir -p "$OUT"
SUM="$OUT/summary.txt"
: > "$SUM"
FAILS=0
BID=studio.swimmeet.app
ASSETS=android/testsender/src/main/assets
note() { echo "$*" | tee -a "$SUM"; }
pass() { note "PASS  $*"; }
fail() { note "FAIL  $*"; FAILS=$((FAILS + 1)); }

# The Info.plist iOS reads to offer the app for meet files.
PL="$APP/Info.plist"
for t in studio.swimmeet.hytek.hy3 studio.swimmeet.hytek.cl2 studio.swimmeet.hytek.hyv studio.swimmeet.hytek.ev3 public.zip-archive; do
  if plutil -p "$PL" | grep -q "\"$t\""; then pass "Info.plist offers the app for $t"; else fail "Info.plist offers the app for $t"; fi
done
plutil -p "$PL" | grep -Eq '"UIFileSharingEnabled" => (1|true)' && pass "saved files show in the Files app" || fail "UIFileSharingEnabled"

python3 -m http.server 8000 --bind 127.0.0.1 >/dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT

DEV=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
d=json.load(sys.stdin)['devices']
c=[(k,x['name'],x['udid']) for k,v in d.items() if 'iOS' in k for x in v if x['name'].startswith('iPhone') and 'Pro' in x['name'] and 'Max' not in x['name']]
c.sort(); print(c[-1][2]); print(c[-1][0], c[-1][1], file=sys.stderr)")
xcrun simctl boot "$DEV" 2>/dev/null; xcrun simctl bootstatus "$DEV" -b >/dev/null
xcrun simctl status_bar "$DEV" override --time 9:41 --batteryState charged --batteryLevel 100 --cellularBars 4 2>/dev/null || true
note "Simulator: $(xcrun simctl list devices -j | python3 -c "import json,sys;d=json.load(sys.stdin)['devices'];print([(k.split('.')[-1],x['name']) for k,v in d.items() for x in v if x['udid']=='$DEV'][0])")"
xcrun simctl install "$DEV" "$APP" && pass "test copy installs" || fail "test copy installs"
DATA=$(xcrun simctl get_app_container "$DEV" "$BID" data)
LOG="$DATA/Library/swim-check.log"
DROP="$DATA/Library/TestDrop"
mkdir -p "$DROP"

shot() {   # small JPEG in the log
  xcrun simctl io "$DEV" screenshot "$OUT/$1.png" >/dev/null 2>&1 || return
  sips -s format jpeg -s formatOptions 55 -Z 800 "$OUT/$1.png" --out "$OUT/$1.jpg" >/dev/null && rm -f "$OUT/$1.png"
}
wait_log() {   # text, seconds
  local t=0
  while [ "$t" -lt "$2" ]; do
    if [ -f "$LOG" ] && grep -qF "$1" "$LOG"; then return 0; fi
    sleep 2; t=$((t + 2))
  done
  return 1
}
cmd() { echo "$1" > "$DROP/z-$1.cmd"; }

# 1. A Meet Results zip is waiting when the app starts (like tapping it in Files with the app closed).
cp "$ASSETS/Meet Results-Test Meet-08Dec2025-001.zip" "$DROP/"
xcrun simctl launch "$DEV" "$BID" -start-url "http://localhost:8000/" >/dev/null
wait_log "page ready" 90 && pass "page loads in the app" || fail "page loads in the app"
wait_log "received Meet Results-Test Meet-08Dec2025-001.zip" 30 && pass "app reads the opened .zip" || fail "app reads the opened .zip"
if wait_log "kind results: Meet Results-Test Meet-08Dec2025-001.zip" 120; then pass "page gets the .zip and sees results"; else fail "page gets the .zip"; fi
sleep 4; shot 1-results-zip

# 2. App open: a .cl2 from Share, then a file from inside a zip with no ending.
cp "$ASSETS/results.cl2" "$DROP/"
wait_log "kind results: results.cl2" 60 && pass "shared .cl2 read as results" || fail "shared .cl2"
cp "$ASSETS/Meet Results-Test Meet-08Dec2025-001" "$DROP/"
wait_log "kind results: Meet Results-Test Meet-08Dec2025-001.hy3" 60 && pass "file with no ending read as .hy3 results" || fail "file with no ending"
sleep 3; shot 2-no-ending

# 3. iOS links the file endings to the app's meet file types.
for e in hy3 cl2 hyv ev3 sd3; do
  grep -qF "type $e = studio.swimmeet.hytek.$e" "$LOG" && pass "iOS knows .$e as a meet file" || fail "iOS knows .$e"
done

# 4. What the page can ask the phone for.
cmd check
wait_log "installed flag 1" 20 && pass "page sees the phone app (and hides Add to Home Screen)" || fail "bridge check"
cmd share
wait_log "share sheet shown" 20 && pass "export saved and Share sheet opens" || fail "Share sheet"
ls "$DATA/Documents/" | grep -q "Results - Test Meet.txt" && pass "export is in Files (On My iPhone > Swim Meet Studio)" || fail "export in Documents"
sleep 2; shot 3-share-sheet
cmd dismiss; sleep 2
cmd print
wait_log "print screen shown" 20 && pass "AirPrint screen opens for a printout" || fail "print screen"
sleep 2; shot 4-print
cmd dismiss; sleep 2
cmd haptic
wait_log "haptic 60" 15 && pass "lane timer STOP buzz reaches the phone" || fail "haptic"
cmd awake
wait_log "keep screen on: true" 15 && pass "lane timer keeps the screen on" || fail "keep screen on"

note ""
note "App log (last lines):"
tail -n 50 "$LOG" 2>/dev/null | cut -c1-300 >> "$SUM"
note ""
note "Failures: $FAILS"
for f in "$OUT"/*.jpg; do [ -f "$f" ] && echo "SHOT $(basename "$f") $(base64 -i "$f" | tr -d '\n')"; done
exit "$FAILS"
