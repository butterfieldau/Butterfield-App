# iPhone Duo Native Validation Checklist

Run this checklist with the EAS iOS build (`eas build --platform ios --profile preview` or `production`) in **Xcode Device Hub / iOS Simulator** and on physical **iPhone Duo** hardware before TestFlight / App Store release.

## 1. Build & Native Bridge Verification
- [ ] Confirm EAS iOS build succeeds on the latest Xcode image (`eas.json` sets `"image": "latest"` on all iOS profiles).
- [ ] Confirm `ButterfieldIphoneDuo` pod autolinks cleanly during `expo prebuild` / `pod install` with no Swift compiler warnings or missing-symbol errors.
- [ ] Confirm `Info.plist` contains `UIRequiresFullScreen = false` and full portrait + landscape orientations for both iPhone and iPad/expanded displays.
- [ ] Confirm standard iPhone and iPad builds run cleanly with no startup exceptions or regressions.

## 2. Display Transitions & State Continuity
Verify that transitioning between **compact outer display → unfolded inner display → partially folded book/tabletop pose → Split View → rotation** preserves state without remounting or resetting:
- [ ] **Auth session:** Signed-in user (Customer, Wholesale, Director, Manager, Staff, Shop Display) remains signed in without returning to the welcome or login screen.
- [ ] **Customer cart & checkout:** Items, selected options, delivery/pickup selection, and form inputs survive unfolding, folding, and rotation without duplicate payment submissions.
- [ ] **Product detail:** Selected option groups and quantity survive transition between stacked layout (outer) and split hero/details layout (unfolded inner).
- [ ] **Shop Display / POS:** Active open tickets, line items, discounts, attached customer, and active tab survive transition between compact bottom tabs and expanded sidebar + two-pane POS.
- [ ] **Wholesale catalog & cart:** Entered product quantities and cart contents survive unfolding and rotation while the grid updates column counts cleanly.

## 3. Reserved Regions, Safe Areas & Navigation Chrome
- [ ] **Floating tab bars** (Customer, Wholesale, Staff/Manager): All tabs and cart circle fit without clipping on the compact outer display and clear bottom + horizontal safe areas, camera occlusions, and vertical-bar edges.
- [ ] **Customer floating cart bar:** Clears the floating tab bar and stays bounded/centered on the unfolded inner display.
- [ ] **PortalHeader** (Shop Display compact mode): Logo, badge, clock pill, and lock button clear top/left/right safe areas and camera occlusions in both portrait and landscape.
- [ ] **Sheets & Modals** (`SwipeDownSheet`, `ProductCustomizerSheet`, `PosPinModal`, `BuildABoxPosModal`, `CustomerModal`): Rotate cleanly across orientations, center within readable max widths on the unfolded inner display, and stay within the lower pane during horizontal tabletop fold poses.
- [ ] **Two-pane split views** (POS `pos.tsx` and Product Detail `product.tsx`): Respect active vertical fold divisions so no buttons, product tiles, or ticket rows sit across the hinge crease.

## 4. Camera & Loyalty QR Scanning
- [ ] **Staff/Shop Display Stamp Scanner** (`StampScanScreen`): Live camera preview fills cleanly across outer/inner display switches and rotation; viewfinder frame scales without clipping; camera-facing toggle switches cleanly between back and front cameras.
- [ ] **POS Attach Customer QR Scanner** (`CustomerModal`): Camera preview and front/back camera toggle work reliably across orientation and display changes.
- [ ] **Scanned Result Card:** Scrolls cleanly in landscape and compact outer displays so "Mark coffee purchase", "Use free coffee", and "Scan next customer" remain reachable.

## 5. Standard iPhone & iPad Regression Checks
- [ ] Standard iPhone in portrait and landscape keeps compact bottom navigation (does not activate Shop Display sidebar in landscape).
- [ ] Standard iPad retains Shop Display sidebar, two-pane POS, multi-column menu/catalog grids, and existing hardware integrations (Star printer / cash drawer / Linkly Cloud).
