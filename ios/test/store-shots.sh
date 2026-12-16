#!/usr/bin/env bash
# App Store screenshots for Swim Meet Studio (run by .github/workflows/ios-swimmeet.yml
# when "Take App Store screenshots" is ticked). The app opens the live site
# (swimmeet.studio) on a 6.9-inch iPhone and a 13-inch iPad: the start screen,
# then a made-up Meet Results zip opened with the app. Full-size PNGs go to
# build/store/ (saved on the run) and, in parts, to the log as STORE lines.
# Usage: store-shots.sh path/to/SwimMeetStudio.app
set -u
APP="$1"
OUT=build/store
mkdir -p "$OUT"
BID=studio.swimmeet.app
ASSETS=android/testsender/src/main/assets

pick() {   # name pattern for the newest matching simulator
  xcrun simctl list devices available -j | python3 -c "
import json,sys,re
d=json.load(sys.stdin)['devices']
c=[(k,x['name'],x['udid']) for k,v in d.items() if 'iOS' in k for x in v if re.search(sys.argv[1], x['name'])]
c.sort(); print(c[-1][2] if c else ''); print(c[-1][:2] if c else 'none', file=sys.stderr)" "$1"
}
run_on() {   # label, udid
  local label="$1" dev="$2"
  [ -n "$dev" ] || { echo "No simulator for $label"; return; }
  xcrun simctl boot "$dev" 2>/dev/null; xcrun simctl bootstatus "$dev" -b >/dev/null
  xcrun simctl status_bar "$dev" override --time 9:41 --dataNetwork wifi --wifiBars 3 --cellularBars 4 --batteryState charged --batteryLevel 100 2>/dev/null || true
  xcrun simctl install "$dev" "$APP"
  local data; data=$(xcrun simctl get_app_container "$dev" "$BID" data)
  xcrun simctl launch "$dev" "$BID" >/dev/null
  sleep 25
  xcrun simctl io "$dev" screenshot "$OUT/$label-1-start.png" >/dev/null
  mkdir -p "$data/Library/TestDrop"
  cp "$ASSETS/Meet Results-Test Meet-08Dec2025-001.zip" "$data/Library/TestDrop/"
  sleep 15
  xcrun simctl io "$dev" screenshot "$OUT/$label-2-file-opened.png" >/dev/null
  xcrun simctl shutdown "$dev" 2>/dev/null || true
}
run_on iphone-6.9 "$(pick '^iPhone 1[6-9] Pro Max$')"
run_on ipad-13 "$(pick '^iPad Pro 13-inch')"
for f in "$OUT"/*.png; do
  [ -f "$f" ] || continue
  echo "STORE-SIZE $(basename "$f") $(sips -g pixelWidth -g pixelHeight "$f" | awk '/pixel/{printf "%s ", $2}')"
  b=$(base64 -i "$f" | tr -d '\n'); n=$(( (${#b} + 59999) / 60000 ))
  for ((i = 0; i < n; i++)); do echo "STORE $(basename "$f") $((i + 1))/$n ${b:$((i * 60000)):60000}"; done
done
