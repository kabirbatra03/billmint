---
name: run-billmint
description: Launch BillMint on a local iOS simulator and drive it to a screen. Use when asked to run, start, screenshot, or visually verify the app on iOS — "run the app", "show me the Add-Item screen", "does this render", "screenshot Settings". Covers the dev-build launch, deep-link navigation, screenshotting below-the-fold content, and the tap limitation.
---

# Running BillMint on the iOS simulator

A dev build is already installed on **iPhone 17 Pro**
(`568E6AAA-3787-43A2-9601-D381DB81C626`), bundle id `com.billmint.app`,
URL scheme `billmintnew`. Expo SDK 57, `ios/` is committed — this is a
dev client, not Expo Go, so Metro must be running before the app can
load a bundle.

## Launch

```bash
U=568E6AAA-3787-43A2-9601-D381DB81C626

# 1. Boot and WAIT. `simctl boot` returns before the device is usable;
#    screenshotting too early fails with "Timeout waiting for screen
#    surfaces" and the device can report Shutdown seconds after Booted.
xcrun simctl bootstatus $U -b
open -a Simulator

# 2. Metro, in the background. Reads .env.local for the Turso + Gemini keys.
npx expo start --dev-client > /tmp/metro.log 2>&1 &
sleep 15   # wait for "Waiting on http://localhost:8081"

# 3. Launch, then give the bundle ~30s on a cold start.
xcrun simctl launch $U com.billmint.app
sleep 30
xcrun simctl io $U screenshot /tmp/01.png
```

Read the screenshot. A grey or blank frame means the bundle never
loaded — check `/tmp/metro.log` before assuming a UI bug.

## Navigate with deep links

**There is no tap.** `idb` and `cliclick` are not installed, and
AppleScript `click at` fails with System Events error `-25204` (the
terminal lacks Accessibility permission). Ask the user to grant
Terminal Accessibility access in System Settings → Privacy & Security
if a flow genuinely needs taps — otherwise route by URL:

```bash
xcrun simctl openurl $U billmintnew://add-item      # also ?mode=ai, ?id=<product>
xcrun simctl openurl $U billmintnew://settings
xcrun simctl openurl $U billmintnew://business-type
xcrun simctl openurl $U billmintnew://stock
sleep 6 && xcrun simctl io $U screenshot /tmp/02.png
```

Deep links land on the screen but cannot press anything on it. Flows
gated behind a button — the edit-save confirmation sheet, the photo
picker, saving a product — are NOT reachable this way. Say so in the
report rather than implying they were verified.

## Seeing content below the fold

Scrolling needs touch, so it is unavailable. To screenshot a field
further down a form, temporarily add `contentOffset` to that
ScrollView, screenshot, then **revert the edit**:

```tsx
<ScrollView contentOffset={{ x: 0, y: 780 }} contentContainerStyle={...}>
```

Fast Refresh applies it in a few seconds; re-issue the deep link so the
screen remounts at the new offset. In Add-Item's form, `y: 780` lands
on the price fields and `y: 1150` hits the bottom (GST). Confirm
`git status` is clean afterwards — this hack must never be committed.

## Notes

- The signed-in account is Kabir Batra, business type **Clothing**, so
  Add-Item shows Size + Color chips. A general/grocery account renders
  a plain form with no options UI.
- The simulator has no camera; "Take photo" cannot be exercised.
- Metro writes to the real Turso database. Screens reflect live data.
- Stop Metro with `pkill -f "expo start --dev-client"` when done.
