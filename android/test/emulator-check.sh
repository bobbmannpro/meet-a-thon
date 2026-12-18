#!/usr/bin/env bash
# Emulator check for the Swim Meet Studio Android app (run by
# .github/workflows/android-swimmeet.yml). The test copy of the app loads this
# repo's index.html from the build machine (http://10.0.2.2:8000/), then a
# small sender app opens and shares made-up meet files with it the way a Files
# app or zip viewer does. Writes build/emu/summary.txt and small screenshots.
set -u
OUT=build/emu
mkdir -p "$OUT"
SUM="$OUT/summary.txt"
: > "$SUM"
FAILS=0
PKG=studio.swimmeet.app.test
SITE=http://10.0.2.2:8000/
note() { echo "$*" | tee -a "$SUM"; }
pass() { note "PASS  $*"; }
fail() { note "FAIL  $*"; FAILS=$((FAILS + 1)); }

python3 -c "import PIL" 2>/dev/null || python3 -m pip install --quiet --user pillow 2>/dev/null || python3 -m pip install --quiet --break-system-packages --user pillow
adb wait-for-device
adb shell 'while [ "$(getprop sys.boot_completed)" != "1" ]; do sleep 2; done'
note "Android $(adb shell getprop ro.build.version.release | tr -d '\r'), WebView $(adb shell dumpsys webviewupdate | grep -m1 'Current WebView package' | tr -d '\r')"

adb install -r android/app/build/outputs/apk/debug/app-debug.apk >/dev/null && pass "test copy installs" || fail "test copy installs"
adb install -r android/testsender/build/outputs/apk/debug/testsender-debug.apk >/dev/null && pass "sender installs" || fail "sender installs"
adb install -r android/app/build/outputs/apk/release/app-release.apk >/dev/null && pass "release APK installs (studio.swimmeet.app)" || fail "release APK installs"

# 1. Does the phone offer the app in "Open with" / Share?
offer() {   # label, then cmd package query-activities arguments
  local label="$1"; shift
  if adb shell cmd package query-activities --brief "$@" | tr -d '\r' | grep -q "^ *studio.swimmeet.app/"; then pass "listed: $label"; else fail "listed: $label"; fi
}
offer "Open with, a file with no type (application/octet-stream)" -a android.intent.action.VIEW -c android.intent.category.DEFAULT -d "content://some.files.app/doc/123" -t application/octet-stream
offer "Open with, a .zip" -a android.intent.action.VIEW -c android.intent.category.DEFAULT -d "content://some.files.app/doc/Meet%20Results.zip" -t application/zip
offer "Open with, a .hy3 the phone calls text/plain" -a android.intent.action.VIEW -c android.intent.category.DEFAULT -d "content://some.files.app/doc/Meet.hy3" -t text/plain
offer "Share, application/octet-stream" -a android.intent.action.SEND -c android.intent.category.DEFAULT -t application/octet-stream
offer "Share, application/zip" -a android.intent.action.SEND -c android.intent.category.DEFAULT -t application/zip

shot() {   # small JPEG of the screen
  adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null || return
  python3 - "$OUT/$1.png" "$OUT/$1.jpg" <<'PY' && rm -f "$OUT/$1.png"
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGB")
im.thumbnail((360, 800))
im.save(sys.argv[2], "JPEG", quality=55)
PY
}
wait_log() {   # pattern, seconds
  local t=0
  while [ "$t" -lt "$2" ]; do
    if adb logcat -d -s SwimmeetWeb:V Swimmeet:V | tr -d '\r' | grep -qF "$1"; then return 0; fi
    sleep 3; t=$((t + 3))
  done
  return 1
}
send() {   # file, how, [mime]
  adb shell am start -n studio.swimmeet.sender/.Send --es file "'$1'" --es how "$2" --es mime "${3:-application/octet-stream}" --es start_url "$SITE" >/dev/null
}

# 2. Cold start: open the results .zip while the app isn't running.
adb shell am force-stop "$PKG"
adb logcat -c
send "Meet Results-Test Meet-08Dec2025-001.zip" view application/zip
wait_log "received Meet Results-Test Meet-08Dec2025-001.zip" 30 && pass "app reads the opened .zip" || fail "app reads the opened .zip"
if wait_log "swimmeet-android: got 1 file(s), kind results: Meet Results-Test Meet-08Dec2025-001.zip" 150; then pass "page gets the .zip and sees results (cold start)"; else fail "page gets the .zip (cold start)"; fi
sleep 4; shot 1-cold-start-zip
note "  cold start log:"
adb logcat -d -s Swimmeet:V SwimSender:V ActivityTaskManager:I | tr -d '\r' | grep -E "Swimmeet|SwimSender|swimmeet" | head -n 20 | sed 's/^/    /' >> "$SUM"

# 3. App already open: a file picked from inside a zip, with no ending.
adb logcat -c
send "Meet Results-Test Meet-08Dec2025-001" view
if wait_log "kind results: Meet Results-Test Meet-08Dec2025-001.hy3" 60; then pass "file with no ending read as .hy3 results (app open)"; else fail "file with no ending (app open)"; fi
sleep 3; shot 2-no-ending

# 4. App already open: Share a .cl2.
adb logcat -c
send "results.cl2" send
if wait_log "kind results: results.cl2" 60; then pass "shared .cl2 read as results"; else fail "shared .cl2"; fi
sleep 3; shot 3-share-cl2

# 5. Continue with Google / Apple (2026-12-17).
tap_text() {   # tap the on-screen element whose text or description is $1
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  local b
  b=$(adb exec-out cat /sdcard/ui.xml | python3 -c "
import re, sys
x = sys.stdin.read()
for n in re.finditer(r'<node [^>]*>', x):
    t = n.group(0)
    if re.search(r'(text|content-desc)=\"[^\"]*' + re.escape(sys.argv[1]), t):
        m = re.search(r'bounds=\"\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]\"', t)
        if m:
            a, b2, c, d = map(int, m.groups()); print((a + c) // 2, (b2 + d) // 2); break
" "$1")
  [ -n "$b" ] && adb shell input tap $b && return 0
  return 1
}
tap_wait() {   # tap_text, retrying for up to $2 seconds while the page draws
  local t=0
  while [ "$t" -lt "${2:-20}" ]; do tap_text "$1" && return 0; sleep 3; t=$((t + 3)); done
  note "  could not find \"$1\" on screen; texts seen:"
  adb exec-out cat /sdcard/ui.xml | grep -o '\(text\|content-desc\)="[^"]\+"' | head -n 25 | sed 's/^/    /' >> "$SUM"
  return 1
}
signin_check() {   # package, label, start_url ("" = the live site)
  adb shell am force-stop "$1"
  adb shell pm clear "$1" >/dev/null 2>&1
  sleep 3   # pm clear can still be closing the app; starting it too soon got it closed again
  adb logcat -c
  if [ -n "$3" ]; then adb shell am start -n "$1/studio.swimmeet.app.MainActivity" --es start_url "$3" >/dev/null
  else adb shell am start -n "$1/studio.swimmeet.app.MainActivity" >/dev/null; fi
  local tries=0
  until wait_log "swimmeet-android: Google and Apple sign-in on" 150; do
    tries=$((tries + 1))
    # The emulator's Google Play services sometimes restart just after boot, and Android
    # closes apps using its fonts with them. Start the app once more if that happened.
    if [ "$tries" -ge 2 ] || adb shell pidof "$1" >/dev/null 2>&1; then break; fi
    note "  $2: the app was closed by the phone (Google services restarting); starting it again"
    adb logcat -c
    if [ -n "$3" ]; then adb shell am start -n "$1/studio.swimmeet.app.MainActivity" --es start_url "$3" >/dev/null
    else adb shell am start -n "$1/studio.swimmeet.app.MainActivity" >/dev/null; fi
  done
  if ! wait_log "swimmeet-android: Google and Apple sign-in on" 3; then
    if [ "$2" = test ]; then fail "test: page turns on Google and Apple sign-in in the app"; shot "4-signin-test-missing"
      adb logcat -d -s SwimmeetWeb:V Swimmeet:V | tr -d '\r' | tail -n 15 | sed 's/^/    /' >> "$SUM"
      adb logcat -d -b crash | tr -d '\r' | tail -n 20 | sed 's/^/    crash: /' >> "$SUM"
      adb logcat -d ActivityManager:I ActivityTaskManager:I '*:S' | tr -d '\r' | grep -i "swimmeet" | tail -n 10 | sed 's/^/    /' >> "$SUM"
    else note "SKIP  $2: the page it loads doesn't offer Google/Apple in the app yet"; fi
    return 1; fi
  pass "$2: page turns on Google and Apple sign-in in the app"
  # A fresh install starts on "What are you here to do?": pick Lane timer (free), which then asks to sign in.
  sleep 4; tap_wait "Lane timer" 12 && sleep 3
  shot "4-signin-$2"
  return 0
}
if signin_check "$PKG" test "$SITE"; then
  # No Google account on the emulator: Android's picker answers "no account" and the page says so.
  if tap_wait "Continue with Google" 20; then
    if wait_log "google: " 30; then pass "test: Continue with Google asks Android ($(adb logcat -d -s Swimmeet:V | tr -d '\r' | grep -m1 -o 'google: [a-z-]*'))"
    else fail "test: Continue with Google reached Android"; fi
    sleep 3; shot 5-google-no-account
    if adb shell pidof "$PKG" >/dev/null 2>&1 && adb shell dumpsys activity activities | tr -d '\r' | grep -m1 "mResumedActivity\|topResumedActivity" | grep -q "$PKG"; then
      pass "test: app is still on screen after Google answers"
    else
      fail "test: app is still on screen after Google answers"
      note "  on top: $(adb shell dumpsys activity activities | tr -d '\r' | grep -m1 'topResumedActivity\|mResumedActivity')"
      adb logcat -d -b crash | tr -d '\r' | tail -n 30 | sed 's/^/    crash: /' >> "$SUM"
      adb logcat -d -s Swimmeet:V ActivityTaskManager:I | tr -d '\r' | tail -n 25 | sed 's/^/    /' >> "$SUM"
    fi
    # Two quick taps used to leave the page stuck on "Please wait…" (Dec 17). Both must get an answer.
    adb logcat -c
    tap_text "Continue with Google"; sleep 1; tap_text "Continue with Google"; tap_text "Please wait"
    sleep 15
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
    if adb exec-out cat /sdcard/ui.xml | grep -q "Please wait"; then
      fail "test: page is not stuck on Please wait after two quick Google taps"; shot 5b-google-stuck
      adb logcat -d -s Swimmeet:V SwimmeetWeb:V | tr -d '\r' | tail -n 15 | sed 's/^/    /' >> "$SUM"
    else pass "test: page is not stuck on Please wait after two quick Google taps"; shot 5b-google-two-taps; fi
  else fail "test: found the Continue with Google button"; fi
  # Phone back button (Dec 18): back goes back one page inside the app, and leaves only from the first page.
  on_top() { adb shell dumpsys activity activities | tr -d '\r' | grep -m1 "topResumedActivity\|mResumedActivity" | grep -q "$PKG"; }
  screen_has() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb exec-out cat /sdcard/ui.xml | grep -q "$1"; }
  if tap_wait "Create account" 15 && sleep 3 && screen_has "First name"; then
    shot 7a-create-account
    adb shell input keyevent KEYCODE_BACK; sleep 3
    if on_top && ! screen_has "First name"; then pass "test: back goes from Create account to Sign in inside the app"; shot 7b-back-to-sign-in
    else fail "test: back goes from Create account to Sign in inside the app"; shot 7b-back-wrong
      note "  on top: $(adb shell dumpsys activity activities | tr -d '\r' | grep -m1 'topResumedActivity\|mResumedActivity')"; fi
    adb shell input keyevent KEYCODE_BACK; sleep 3
    if on_top; then fail "test: back from the first page leaves the app"; shot 7c-did-not-leave
    else pass "test: back from the first page leaves the app"; fi
  else fail "test: found Create account to test the back button"; fi
fi
# The real app on the live site: Apple's sign-in window opens over the app (needs swimmeet.studio's page with this change).
if signin_check studio.swimmeet.app live ""; then
  if tap_wait "Continue with Apple" 20; then
    if wait_log "sign-in window opened" 40; then pass "live: Continue with Apple opens the sign-in window"; sleep 8; shot 6-apple-window
      adb shell input keyevent KEYCODE_BACK; sleep 1; adb shell input keyevent KEYCODE_BACK
      if wait_log "sign-in window closed" 15; then pass "live: Back closes the sign-in window"; else fail "live: Back closes the sign-in window"; fi
    else fail "live: Continue with Apple opens the sign-in window"; fi
  else fail "live: found the Continue with Apple button"; fi
fi

note ""
note "Page console (last lines):"
adb logcat -d -s SwimmeetWeb:V Swimmeet:V SwimSender:V | tr -d '\r' | tail -n 40 >> "$SUM"
note ""
note "Failures: $FAILS"
exit "$FAILS"
