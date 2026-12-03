#!/usr/bin/env bash
# Drive the installed APK at phone, opened-fold, and PDA sizes.
set -euo pipefail

test -f android/app/build/outputs/apk/debug/app-debug.apk
ROOT=$PWD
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
  adb shell am start -W -n com.czair.warehouse/.MainActivity --es cz_bundle 1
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

require_focus() {
  local name="$1"
  adb shell cmd statusbar collapse >/dev/null 2>&1 || true
  adb shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp' | tee "${name}-focus.txt"
  if ! grep -q 'com.czair.warehouse/.MainActivity' "${name}-focus.txt"; then
    echo "Warehouse app is not the focused window"
    adb logcat -d | tail -n 60 | tee "${name}-log.txt"
    return 1
  fi
}

focus_app() {
  local name="$1"
  local i
  for i in 1 2 3; do
    wait_painted
    dismiss_anr
    if require_focus "$name"; then
      return 0
    fi
    echo "Bringing the app forward (attempt ${i})"
  done
  return 1
}

# Resume the current page. Does not force-stop, so a products or item screen stays open.
show_app() {
  local name="$1"
  if require_focus "$name"; then
    return 0
  fi
  echo "App left the foreground, resuming it"
  adb shell am start -n com.czair.warehouse/.MainActivity --es cz_bundle 1
  sleep 2
  dismiss_anr
  require_focus "$name"
}

tap_products() {
  local mode="$1" width="$2" height="$3"
  if [ "$mode" = "fold" ]; then
    # Side rail on a 2176x1812 capture. Products sits above Reorder.
    adb shell input tap 110 800
  elif [ "$width" -le 800 ]; then
    # PDA capsule is narrower, so Products is right of centre.
    adb shell input tap $((width * 54 / 100)) $((height * 90 / 100))
  else
    adb shell input tap $((width * 58 / 100)) $((height * 92 / 100))
  fi
}

assert_scrolled() {
  local name="$1" width="$2" height="$3" x="${4:-$((width / 2))}"
  adb logcat -c || true
  adb shell input swipe "$x" $((height * 70 / 100)) "$x" $((height * 38 / 100)) 280
  sleep 1
  adb shell input touchscreen swipe "$x" $((height * 72 / 100)) "$x" $((height * 36 / 100)) 280
  sleep 1
  adb logcat -d | grep -oE 'CZ_SCROLL [0-9]+ [0-9]+' | tee "${name}-scroll.txt" || true
  python3 - "$name" "${name}-scroll.txt" << 'PY'
import sys
name, path = sys.argv[1], sys.argv[2]
rows = []
try:
    text = open(path, encoding="utf-8", errors="replace").read().splitlines()
except FileNotFoundError:
    text = []
for line in text:
    parts = line.split()
    if len(parts) >= 3 and parts[0] == "CZ_SCROLL":
        rows.append((int(parts[1]), int(parts[2])))
print(name, "scroll samples", rows[-6:])
if not rows:
    raise SystemExit(f"{name}: no CZ_SCROLL marker after the swipe")
top = max(item[0] for item in rows)
room = max(item[1] for item in rows)
if room > 48 and top < 16:
    raise SystemExit(f"{name}: content can scroll {room}px but the swipe left it at {top}")
print(f"{name}: scrolled to {top} of {room}")
PY
}

tap_label() {
  local label="$1"
  adb shell uiautomator dump /sdcard/window.xml >/dev/null 2>&1 || return 1
  adb exec-out cat /sdcard/window.xml > ui.xml 2>/dev/null || return 1
  local point
  point="$(python3 - "$label" ui.xml << 'PY'
import re, sys
label, path = sys.argv[1], sys.argv[2]
xml = open(path, encoding="utf-8", errors="replace").read()
for node in re.findall(r"<node [^>]*>", xml):
    if f'text="{label}"' not in node and f'content-desc="{label}"' not in node:
        continue
    bounds = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node)
    if not bounds:
        continue
    x1, y1, x2, y2 = (int(bounds.group(i)) for i in range(1, 5))
    print((x1 + x2) // 2, (y1 + y2) // 2)
    raise SystemExit(0)
raise SystemExit(1)
PY
)" || return 1
  adb shell input tap $point
}

tap_first_item() {
  local mode="$1" width="$2" height="$3"
  if [ "$mode" = "fold" ]; then
    adb shell input tap $((width * 35 / 100)) 560
  else
    adb shell input tap $((width / 2)) $((height * 42 / 100))
  fi
}

drive() {
  local name="$1" width="$2" height="$3" density="$4" mode="$5"
  adb shell wm size "${width}x${height}"
  adb shell wm density "$density"
  local i
  for i in $(seq 1 15); do
    if adb shell wm size | grep -q "${width}x${height}"; then
      break
    fi
    sleep 1
  done
  sleep 2
  focus_app "$name"
  capture "${name}-home.png"
  assert_scrolled "$name" "$width" "$height"
  # Return to the top before the next gesture.
  adb shell input swipe $((width / 2)) $((height * 30 / 100)) $((width / 2)) $((height * 80 / 100)) 200
  sleep 1
  dismiss_anr
  show_app "$name"
  capture "${name}-home.png"
  # Swipe inside the list. Starting at 55% avoids the status bar and the notification shade.
  adb shell input swipe $((width / 2)) $((height * 55 / 100)) $((width / 2)) $((height * 80 / 100)) 400
  sleep 1
  adb shell input swipe $((width / 2)) $((height * 70 / 100)) $((width / 2)) $((height * 40 / 100)) 300
  sleep 2
  adb shell dumpsys gfxinfo com.czair.warehouse framestats > "${name}-gfxinfo.txt" || true
  # Return to the top so the capsule is on screen before the tab tap.
  adb shell input swipe $((width / 2)) $((height * 30 / 100)) $((width / 2)) $((height * 85 / 100)) 200
  sleep 1
  tap_products "$mode" "$width" "$height"
  sleep 3
  show_app "$name"
  capture "${name}-products.png"
  assert_scrolled "${name}-products" "$width" "$height"
  adb shell input swipe $((width / 2)) $((height * 30 / 100)) $((width / 2)) $((height * 80 / 100)) 200
  sleep 1
  tap_first_item "$mode" "$width" "$height"
  sleep 3
  show_app "$name"
  capture "${name}-item.png"
  tap_label Specs || true
  sleep 1
  local item_x=$((width / 2))
  if [ "$mode" = "fold" ]; then
    item_x=$((width * 78 / 100))
  fi
  assert_scrolled "${name}-item" "$width" "$height" "$item_x"
  adb shell input keyevent 4
  sleep 1
}

wait_page() {
  local marker="$1" file="$2"
  local i
  for i in $(seq 1 40); do
    dismiss_anr
    adb logcat -d > "$file" || true
    if grep -q "$marker" "$file"; then
      return 0
    fi
    sleep 1
  done
  echo "Missing marker: $marker"
  tail -n 80 "$file" || true
  return 1
}

# Cold start on a hash. A second start without the extra used to drop the route and leave the dashboard up.
open_route() {
  local name="$1" route="$2" marker="$3" file="$4"
  adb shell am force-stop com.czair.warehouse
  adb logcat -c || true
  # Quote the hash for the device shell. A bare # is a comment, so --es cz_route loses its value.
  adb shell "am start -W -n com.czair.warehouse/.MainActivity --es cz_bundle 1 --es cz_route '$route'"
  wait_page "$marker" "${name}-logcat.txt"
  sleep 1
  capture "$file"
}

assert_receipt_list() {
  local name="$1" expect_rail="$2"
  python3 - "$name" "$expect_rail" "${name}-logcat.txt" << 'PY'
import re, sys
name, expect_rail, path = sys.argv[1:]
text = open(path, encoding="utf-8", errors="replace").read()
counts = [int(item) for item in re.findall(r"CZ_PAGE receipts list (\d+)", text)]
print(name, "receipt list counts", counts[-6:])
if not counts or max(counts) < 3:
    raise SystemExit(f"{name}: expected the three migrated receipts, saw {counts}")
rails = re.findall(r"CZ_PAGE receipts list \d+ (rail \d+ \d+ \d+|norail)", text)
print(name, "rail samples", rails[-4:])
if expect_rail == "rail":
    if not any(item.startswith("rail ") for item in rails):
        raise SystemExit(f"{name}: fold rail did not report its destinations ({rails[-4:]})")
else:
    if not any(item == "norail" for item in rails):
        raise SystemExit(f"{name}: phone layout should not show the fold rail ({rails[-4:]})")
print(f"{name}: receipt list ok")
PY
}

capture_receipts() {
  local name="$1" width="$2" height="$3" density="$4" rail="$5"
  adb shell wm size "${width}x${height}"
  adb shell wm density "$density"
  sleep 1
  open_route "$name" "#/receipts" "CZ_PAGE receipts list" "${name}-receipts.png"
  assert_receipt_list "$name" "$rail"
  if [ "$rail" = "rail" ]; then
    reach_fold_rail "$name"
  fi
}

# The opened Fold rail scrolls. Swipe its left strip until the last item sits inside the rail.
reach_fold_rail() {
  local name="$1"
  local i
  for i in 1 2 3 4 5 6 7 8; do
    adb shell input swipe 120 1500 120 450 280
    sleep 0.4
  done
  adb logcat -d > "${name}-rail-logcat.txt" || true
  python3 - "$name" "${name}-rail-logcat.txt" << 'PY'
import re, sys
name, path = sys.argv[1:]
text = open(path, encoding="utf-8", errors="replace").read()
marks = re.findall(r"CZ_RAIL (\d+) (\d+) (reachable|below) (.+)", text)
print(name, "rail reach", marks[-6:])
if not marks or marks[-1][2] != "reachable":
    raise SystemExit(f"{name}: last fold rail item was not reachable ({marks[-3:]})")
print(f"{name}: last rail item reachable ({marks[-1][3].strip()})")
PY
}

capture_receipt_extra() {
  local name="$1" width="$2" height="$3" density="$4" route="$5" marker="$6" file="$7"
  adb shell wm size "${width}x${height}"
  adb shell wm density "$density"
  sleep 1
  open_route "$name" "$route" "$marker" "$file"
}

sweep() {
  local name="$1" width="$2" height="$3" density="$4"
  adb shell wm size "${width}x${height}"
  adb shell wm density "$density"
  sleep 2
  focus_app "$name"
  node "$ROOT/.github/scroll-sweep.mjs" "$name" "$width" "$height"
}

assert_live_shell() {
  adb logcat -c || true
  adb shell am force-stop com.czair.warehouse
  adb shell am start -W -n com.czair.warehouse/.MainActivity
  local i
  for i in $(seq 1 40); do
    if adb logcat -d | grep -q "CZ_SHELL live https://l20260103.github.io/czairwh/"; then
      echo "APK is showing the live site"
      return 0
    fi
    if adb logcat -d | grep -q "CZ_SHELL bundle "; then
      echo "APK showed the packed copy while the network was up"
      adb logcat -d | grep CZ_SHELL || true
      return 1
    fi
    sleep 1
  done
  echo "APK did not report the live site"
  adb logcat -d | grep CZ_SHELL || true
  return 1
}

assert_offline_bundle() {
  adb logcat -c || true
  adb shell am force-stop com.czair.warehouse
  adb shell "am start -W -n com.czair.warehouse/.MainActivity --es cz_offline 1"
  local i
  for i in $(seq 1 40); do
    if adb logcat -d | grep -q "CZ_SHELL bundle "; then
      echo "A failed live load used the packed copy"
      return 0
    fi
    sleep 1
  done
  echo "A failed live load did not use the packed copy"
  adb logcat -d | grep CZ_SHELL || true
  return 1
}

assert_live_shell

drive phone 1080 2400 420 phone
drive fold 2176 1812 420 fold
drive cover 904 2316 320 phone
drive pda 720 1440 320 phone

capture_receipts phone 1080 2400 420 phone
capture_receipts fold 2176 1812 420 rail
capture_receipts cover 904 2316 320 phone
capture_receipts pda 720 1440 320 phone
capture_receipt_extra phone-form 1080 2400 420 "#/receipts?receive=1" "CZ_PAGE receipts form" phone-receipt-form.png
capture_receipt_extra phone-detail 1080 2400 420 "#/receipts?po=PO14931" "CZ_PAGE receipts detail" phone-receipt-detail.png
capture_receipt_extra fold-form 2176 1812 420 "#/receipts?receive=1" "CZ_PAGE receipts form" fold-receipt-form.png
capture_receipt_extra fold-detail 2176 1812 420 "#/receipts?po=PO14864" "CZ_PAGE receipts detail" fold-receipt-detail.png

capture_tools() {
  local name="$1" width="$2" height="$3" density="$4"
  adb shell wm size "${width}x${height}"
  adb shell wm density "$density"
  sleep 1
  open_route "$name-tools" "#/tools" "CZ_PAGE tools list" "${name}-tools.png"
  python3 - "$name" "${name}-tools-logcat.txt" << 'PY'
import re, sys
name, path = sys.argv[1:]
text = open(path, encoding="utf-8", errors="replace").read()
counts = [int(item) for item in re.findall(r"CZ_PAGE tools list (\d+)", text)]
print(name, "tool list counts", counts[-4:])
if not counts:
    raise SystemExit(f"{name}: tools page did not report its list")
print(f"{name}: tool list ok ({max(counts)} open)")
PY
}

capture_tools phone 1080 2400 420
capture_tools fold 2176 1812 420
capture_tools cover 904 2316 320
capture_tools pda 720 1440 320
capture_receipt_extra phone-tool-form 1080 2400 420 "#/tools?new=1" "CZ_PAGE tools form" phone-tool-form.png
capture_receipt_extra fold-tool-form 2176 1812 420 "#/tools?new=1" "CZ_PAGE tools form" fold-tool-form.png

sweep phone 1080 2400 420
sweep fold 2176 1812 420
sweep cover 904 2316 320
sweep pda 720 1440 320

adb shell cmd uimode night yes
sleep 2
drive dark-phone 1080 2400 420 phone
drive dark-fold 2176 1812 420 fold
drive dark-cover 904 2316 320 phone
drive dark-pda 720 1440 320 phone

capture_receipts dark-phone 1080 2400 420 phone
capture_receipts dark-fold 2176 1812 420 rail
capture_receipts dark-cover 904 2316 320 phone
capture_receipts dark-pda 720 1440 320 phone
capture_tools dark-phone 1080 2400 420
capture_tools dark-fold 2176 1812 420
capture_tools dark-cover 904 2316 320
capture_tools dark-pda 720 1440 320

sweep dark-phone 1080 2400 420
sweep dark-fold 2176 1812 420
sweep dark-cover 904 2316 320
sweep dark-pda 720 1440 320
adb shell cmd uimode night no
assert_offline_bundle
echo "emulator smoke finished"
