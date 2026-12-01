#!/usr/bin/env bash
# Drive the installed APK at phone, opened-fold, and PDA sizes.
set -euo pipefail

test -f android/app/build/outputs/apk/debug/app-debug.apk
sudo apt-get update -y
sudo apt-get install -y python3-pil

adb wait-for-device
adb shell 'while [[ -z $(getprop sys.boot_completed) ]]; do sleep 2; done'
adb install -r android/app/build/outputs/apk/debug/app-debug.apk

mkdir -p emulator-artifacts
cd emulator-artifacts

not_black() {
  python3 - "$1" << 'PY'
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGB")
sample = list(im.resize((64, 64)).getdata())
dark = sum(1 for r, g, b in sample if r + g + b < 36)
ratio = dark / len(sample)
print(f"{sys.argv[1]} dark_ratio={ratio:.3f} size={im.size}")
if ratio > 0.9:
    sys.exit(1)
PY
}

capture() {
  local file="$1"
  adb exec-out screencap -p > "$file"
  if ! not_black "$file"; then
    echo "exec-out frame is black, trying a device-side capture"
    adb shell screencap -p "/sdcard/cz-frame.png"
    adb pull /sdcard/cz-frame.png "$file"
    not_black "$file"
  fi
}

dismiss_anr() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || return 0
  adb pull /sdcard/ui.xml ui.xml >/dev/null 2>&1 || return 0
  if ! grep -q "isn't responding" ui.xml; then
    return 0
  fi
  echo "Dismissing an app-not-responding dialog"
  local tap
  tap="$(python3 - << 'PY'
import re
xml = open("ui.xml", encoding="utf-8", errors="replace").read()
match = re.search(r'text="(?:Wait|Close app)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', xml)
if not match:
    match = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"[^>]*text="(?:Wait|Close app)"', xml)
if match:
    x1, y1, x2, y2 = map(int, match.groups())
    print(f"{(x1 + x2) // 2} {(y1 + y2) // 2}")
PY
)"
  if [ -n "$tap" ]; then
    adb shell input tap $tap
    sleep 2
  fi
}

wait_painted() {
  adb logcat -c || true
  adb shell input keyevent KEYCODE_WAKEUP || true
  adb shell wm dismiss-keyguard || true
  adb shell am force-stop com.czair.warehouse
  adb shell am start -W -n com.czair.warehouse/.MainActivity
  local i
  for i in $(seq 1 40); do
    if adb logcat -d | grep -q CZ_APP_READY; then
      echo "WebView painted"
      sleep 3
      return 0
    fi
    sleep 2
  done
  echo "CZ_APP_READY was not seen"
  adb logcat -d | tail -n 80
  return 1
}

drive() {
  local name="$1" width="$2" height="$3" density="$4"
  adb shell wm size "${width}x${height}"
  adb shell wm density "$density"
  wait_painted
  dismiss_anr
  adb shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp' | tee "${name}-focus.txt"
  capture "${name}-home.png"
  dismiss_anr
  capture "${name}-home.png"
  adb shell input swipe $((width / 2)) $((height * 35 / 100)) $((width / 2)) $((height * 75 / 100)) 500
  sleep 2
  adb shell dumpsys gfxinfo com.czair.warehouse framestats > "${name}-gfxinfo.txt" || true
  adb shell input tap $((width * 58 / 100)) $((height * 90 / 100))
  sleep 3
  capture "${name}-products.png"
  adb shell input tap $((width / 2)) $((height * 42 / 100))
  sleep 3
  capture "${name}-item.png"
  adb shell input keyevent 4
  sleep 1
}

drive phone 1080 2400 420
drive fold 2176 1812 420
drive pda 720 1440 320
echo "emulator smoke finished"
