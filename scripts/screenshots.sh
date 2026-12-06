#!/usr/bin/env bash
# Builds the app for the iOS Simulator, runs it with demo data, and saves a
# screenshot of each tab to ./screenshots. Used by CI; works on any Mac too.
set -euo pipefail

OUT="${1:-screenshots}"
mkdir -p "$OUT"

DEVICE_ID=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
devices = json.load(sys.stdin)["devices"]
iphones = [d for runtime, ds in devices.items() if "iOS" in runtime for d in ds if d["name"].startswith("iPhone") and "Pro Max" not in d["name"] and "Plus" not in d["name"] and " e" not in d["name"]]
iphones.sort(key=lambda d: d["name"], reverse=True)
print(iphones[0]["udid"])
')
echo "Using simulator $DEVICE_ID"

xcodebuild \
  -project ExpenseApp.xcodeproj \
  -scheme ExpenseApp \
  -destination "id=$DEVICE_ID" \
  -derivedDataPath build \
  CODE_SIGNING_ALLOWED=NO \
  build | tail -20

APP=$(find build/Build/Products -name "ExpenseApp.app" -maxdepth 3 | head -1)
BUNDLE_ID=uk.expenseapp.ExpenseApp

xcrun simctl boot "$DEVICE_ID" || true
xcrun simctl bootstatus "$DEVICE_ID" -b
xcrun simctl status_bar "$DEVICE_ID" override --time "9:41" --batteryState charged --batteryLevel 100 --cellularBars 4 || true
xcrun simctl install "$DEVICE_ID" "$APP"

for tab in 0 1 2; do
  case $tab in 0) name=1-spending;; 1) name=2-groceries;; 2) name=3-apple-pay-setup;; esac
  xcrun simctl launch --terminate-running-process "$DEVICE_ID" "$BUNDLE_ID" -demo -tab "$tab"
  sleep 8
  xcrun simctl io "$DEVICE_ID" screenshot "$OUT/$name.png"
  echo "Saved $OUT/$name.png"
done

# Zip the simulator build for Appetize (browser preview).
(cd "$(dirname "$APP")" && zip -qr "$OLDPWD/$OUT/ExpenseApp-simulator.zip" ExpenseApp.app)
