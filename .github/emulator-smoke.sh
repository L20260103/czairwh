#!/usr/bin/env bash
# Installs the debug APK and captures a phone, an opened fold, and a PDA.
set -euo pipefail

SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-/usr/local/lib/android/sdk}}"
export ANDROID_SDK_ROOT="$SDK"
SM="$(find "$SDK" -type f -name sdkmanager | head -1)"
yes | "$SM" --sdk_root="$SDK" --licenses >/dev/null || true
"$SM" --sdk_root="$SDK" --install "platforms;android-37.0" "build-tools;36.0.0" \
  || "$SM" --sdk_root="$SDK" --install "platforms;android-37" "build-tools;36.0.0"
if [ -d "$SDK/platforms/android-37.0" ] && [ ! -e "$SDK/platforms/android-37" ]; then
  ln -s android-37.0 "$SDK/platforms/android-37"
fi

npx cap sync android
cd android
chmod +x ./gradlew
ok=0
for attempt in 1 2 3 4 5; do
  if ./gradlew assembleDebug --no-daemon; then
    ok=1
    break
  fi
  echo "Gradle attempt ${attempt} failed. Waiting before retry."
  sleep $((attempt * 25))
done
test "$ok" = 1
cd ..

adb wait-for-device
adb shell 'while [[ -z $(getprop sys.boot_completed) ]]; do sleep 2; done'
adb install -r android/app/build/outputs/apk/debug/app-debug.apk

mkdir -p emulator-artifacts
cd emulator-artifacts

drive() {
  local name="$1" width="$2" height="$3" density="$4"
  adb shell wm size "${width}x${height}"
  adb shell wm density "$density"
  adb shell am force-stop com.czair.warehouse
  adb shell am start -n com.czair.warehouse/.MainActivity
  sleep 14
  adb exec-out screencap -p > "${name}-home.png"
  # Products tab sits in the centred capsule, right of centre.
  adb shell input tap $((width * 58 / 100)) $((height * 90 / 100))
  sleep 3
  adb exec-out screencap -p > "${name}-products.png"
  # A row in the list.
  adb shell input tap $((width / 2)) $((height * 42 / 100))
  sleep 3
  adb exec-out screencap -p > "${name}-item.png"
  # Edit material is a row under the hero.
  adb shell input tap $((width / 2)) $((height * 62 / 100))
  sleep 2
  adb exec-out screencap -p > "${name}-edit.png"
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
