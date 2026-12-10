#!/bin/bash
# Boots an iPhone simulator, installs the unsigned app, and saves one PNG per main screen.
# The app is launched with CZ_MOCK=1 so it never calls Supabase.
set -euo pipefail

UDID="${1:?simulator udid}"
APP="${2:?path to CoolzoneWarehouse.app}"
OUT="${3:?output directory}"
BUNDLE_ID="com.czair.warehouse.ios"

mkdir -p "$OUT"
xcrun simctl boot "$UDID" || true
xcrun simctl bootstatus "$UDID" -b
xcrun simctl ui "$UDID" appearance light || true
xcrun simctl status_bar "$UDID" override --time "9:41" --batteryState charged --batteryLevel 100 --cellularMode active --cellularBars 4 --wifiMode active --wifiBars 3 || true
xcrun simctl install "$UDID" "$APP"

screens=(dashboard common products detail stock history reorder orders map receipts tools services)
for screen in "${screens[@]}"; do
  xcrun simctl terminate "$UDID" "$BUNDLE_ID" || true
  SIMCTL_CHILD_CZ_MOCK=1 SIMCTL_CHILD_CZ_SCREEN="$screen" xcrun simctl launch "$UDID" "$BUNDLE_ID" -CZMock -CZScreen "$screen"
  sleep 5
  xcrun simctl io "$UDID" screenshot "$OUT/${screen}.png"
  test -s "$OUT/${screen}.png"
done
