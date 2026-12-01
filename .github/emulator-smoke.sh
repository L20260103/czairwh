#!/usr/bin/env bash
# Installs the debug APK and captures a phone, an opened fold, and a PDA.
set -euo pipefail

test -f android/app/build/outputs/apk/debug/app-debug.apk

adb wait-for-device
adb shell 'while [[ -z $(getprop sys.boot_completed) ]]; do sleep 2; done'
adb install -r android/app/build/outputs/apk/debug/app-debug.apk

mkdir -p emulator-artifacts
cd emulator-artifacts

drive() {
  local name="$1" width="$2" height="$3" density="$4"
  adb shell wm size "${width}x${height}"
  adb shell wm density "$density"
  adb shell input keyevent KEYCODE_WAKEUP
  adb shell wm dismiss-keyguard || true
  adb shell am force-stop com.czair.warehouse
  adb shell am start -W -n com.czair.warehouse/.MainActivity
  sleep 20
  adb shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp' | tee "${name}-focus.txt"
  adb shell screencap -p "/sdcard/${name}-home.png"
  adb pull "/sdcard/${name}-home.png" "${name}-home.png"
  # Products tab sits in the centred capsule, right of centre.
  adb shell input tap $((width * 58 / 100)) $((height * 90 / 100))
  sleep 3
  adb shell screencap -p "/sdcard/${name}-products.png"
  adb pull "/sdcard/${name}-products.png" "${name}-products.png"
  # A row in the list.
  adb shell input tap $((width / 2)) $((height * 42 / 100))
  sleep 3
  adb shell screencap -p "/sdcard/${name}-item.png"
  adb pull "/sdcard/${name}-item.png" "${name}-item.png"
  # Edit material is a row under the hero.
  adb shell input tap $((width / 2)) $((height * 62 / 100))
  sleep 2
  adb shell screencap -p "/sdcard/${name}-edit.png"
  adb pull "/sdcard/${name}-edit.png" "${name}-edit.png"
  adb shell input swipe $((width / 2)) $((height * 30 / 100)) $((width / 2)) $((height * 70 / 100)) 400
  sleep 2
  adb shell input keyevent 4
  sleep 1
  adb shell dumpsys gfxinfo com.czair.warehouse > "${name}-gfxinfo.txt" || true
  test -s "${name}-home.png"
}

drive phone 1080 2400 420
drive fold 2176 1812 420
drive pda 720 1440 320
echo "emulator smoke finished"
