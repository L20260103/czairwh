# Coolzone Warehouse

Coolzone Heating & Cooling keeps one stock book for the warehouse. Staff look up a material, see what is on hand, and record a receipt, an issue, or a return. The same data is on the website, a phone, an opened Galaxy Fold, and the N60B scanner.

The live site is [https://l20260103.github.io/czairwh/](https://l20260103.github.io/czairwh/).

The sideload APK is [app-debug.apk](https://github.com/L20260103/czairwh/releases/download/apk-latest/app-debug.apk) on the `apk-latest` release. It is a debug build. After the live-site APK is installed once, it opens https://l20260103.github.io/czairwh/ on each launch, so a later UI change arrives without another install. If that site cannot be reached, the APK uses the copy packed inside it. The long emulator drive is started by hand from the Actions tab. It does not block the site or `apk-latest`. Both of those update when a pull request is merged to `main`.

There is no login. Anyone with the address can read and change stock. The publishable Supabase key is in the client on purpose. Do not put a service role or secret key in this repository.

## Install on a Samsung phone

1. Download `app-debug.apk`.
2. Open Settings, then Security and privacy, then Install unknown apps. Allow the app you use to open the file (Chrome, My Files, or the download manager).
3. Open the APK and install. The name is Coolzone Warehouse, package `com.czair.warehouse`. The launch screen is white with the Coolzone mark.
4. If Android blocks the install, confirm the file finished downloading and that unknown apps are allowed for that source.

## Install on the N60B

The N60B is a Blovedream / LECOM PDA (Android 10 or 13, 720×1440, about 360×720 CSS). Use the same APK.

1. Copy the APK onto the device or download it in the browser.
2. Allow installs from that source, then open the APK.
3. In the device Scan Setting app, set output to Broadcast, action `android.intent.ACTION_DECODE_DATA`, and key `barcode_string`. The side keys and the handle trigger then reach every screen while the app is in front.
4. Open More, then Scanner, and use Test scan. Keyboard output still works if the device is left in keyboard mode.

## iPhone home screen

There is no App Store build. Safari can put the live site on the home screen.

1. Open https://l20260103.github.io/czairwh/ in Safari.
2. Tap Share, then Add to Home Screen. The name under the icon is Coolzone WH.
3. Open it from the home screen. The launch screen is white with the Coolzone logo, then the app fades in. It fills the screen, including the area around the notch, and the page keeps a gap for the status bar and the home indicator.
4. Camera check: tap the blue scan button and allow the camera. The rear camera opens and reads the barcode. A light button shows when the phone can turn the torch on. Android phones that already have a barcode reader keep using that reader.
5. The home-screen app does not keep a copy of the pages. The next open loads the current site, so a web update shows up without installing anything again.

## Native iPhone app

`ios/` is a SwiftUI app for iPhone. It uses the same Supabase project and the publishable anon key the website already ships. The phone tabs are Dashboard, Common, Stock, and Products, with History, Reorder, Orders, the warehouse map, PO receipts, tools, and service parts under More. The screen is English, the canvas is the same grey, and cards are white with the blue accent.

An issue needs a job number and a recipient, and the quantity cannot pass what is on hand. A return needs a job number and who returned it. If that job already has issues, the return cannot pass what is still returnable. A return is still allowed when the job has no issue. The operator starts as Jack Li. The same movement posted again within 30 seconds is rejected. Reorder status is only on the Reorder screen. Saving a movement writes the stock book and does not change names, SKUs, prices, shelf quantities, or older movements. PO receipts, tool checkouts, and service parts are not stock.

There is no App Store build yet. CI builds it for the iOS Simulator with signing turned off, runs the unit tests, and saves screenshots from mock data. Tests and that workflow do not write to the production database.

### Install on a real iPhone

1. Use a Mac with Xcode, and an Apple Developer account. A free personal team can install onto a phone you plug in. TestFlight needs the paid Apple Developer Program.
2. Open `ios/CoolzoneWarehouse.xcodeproj`. The bundle id is `com.czair.warehouse.ios`. If that id is already taken for your team, change it to one you own and register the new id under Certificates, Identifiers & Profiles.
3. Select the CoolzoneWarehouse target, open Signing & Capabilities, and choose your Team. Xcode creates a development certificate and a provisioning profile for that bundle id. Leave the publishable Supabase key as it is. Do not add a service role or secret key.
4. Plug in the iPhone, choose it as the run destination, and press Run. On the phone, open Settings, General, VPN & Device Management, and trust the developer certificate.
5. For someone who does not have the Mac: Product, Archive, then Distribute App, App Store Connect. In App Store Connect, open TestFlight and add the testers. That needs the paid program, the same bundle id on the team, a distribution certificate, and an App Store Connect app record. The first upload is reviewed as a beta build.

## Screens

The phone and a folded Fold use a floating capsule: Dashboard, Common, Stock, Products, More, plus a separate Scan button. An opened Fold (about 768–1023px wide) uses a side rail. Desktop at 1024px and wider uses the sidebar and is otherwise unchanged.

| Screen | What it does |
| --- | --- |
| Dashboard | Stocked count, movement count, Receipt / Issue / Return, restock, today's count, three recent movements, and common items. Desktop keeps the original KPI row. |
| Common | Materials starred from a row or from the item screen. |
| Stock | Receipt, issue, or return. One search box accepts a scan or typing. |
| Products | Search, supplier chip, filters chip, and a dense list. Each price is ex GST, with the inc-GST amount under it. Swipe a row for Issue or Receipt. Load more sits under the last card, including a tall card that shows the price, and the list scrolls clear of the bottom bar. |
| Item | Quantity and unit, a minimum chip, and shelf chips from the warehouse map. Overview / History / Suppliers. Receipt, Issue, and Return are tonal pills. The list underneath is covered. |
| Low stock | Materials flagged Needs restock, with history of the flag. |
| Reorder | Suggested reorder for consumables that are under the minimum. |
| Warehouse map | Cells, quantities, and notes. The emergency exit label stays fully visible, including on a phone. Bay M is under Pipe Area and above G. S4 is left of S1. G, H, and M have four levels. K1-2 and K2-2 are one wide cell for 100mm black pipe. K1-3 notes two Daikin FBA85BVMA units. L level 3 is one wide cell for grilles. L1-1 notes the Profix electrical materials. I1-1 stays the recycling bin. A receipt from a cell can set the supplier. |
| Inventory | Materials that have had a movement. The search box, and the search in the top bar, also find any active material that has never been stocked. |
| History | Movements, with filters. Operator, job, reference, notes, and quantity can be corrected later. A quantity change updates stock by the difference. The same Edit action is on a product's History tab. |
| Orders | One place for orders sent and receipts. The selected segment is marked by a pill that sits on that half. Orders Sent follows supplier orders. Record a chase stores the time, adds one to the chase count, and the button says so. A second tap in the next moment does not record another chase. Chased lists orders that have been chased and are still awaiting a reply. They leave Awaiting reply. Marking an order confirmed, partial, delivered, or cancelled takes it off Chased. Partial is an order that was only partly delivered. It has its own list, and Mark delivered is there when the rest arrives. Partial orders are not listed under Awaiting reply, Confirmed, or Chased. On a phone the filter chips scroll in one row, and the action buttons sit above the bottom bar. Receipts is the history of goods that arrived. An old receipts address opens the Receipts segment. |
| Services | Spare parts received from manufacturers. Not warehouse stock. |
| Suppliers | Supplier records, their ex-GST prices, and an optional price comparison. |
| Categories | The category tree. Expanding a branch shows its materials. |
| Employees | Add, rename, or deactivate staff. Rows are not deleted. |
| Labels | Print a Coolzone barcode label. |
| Scanner | Result action, extra, trigger, and Test scan. |

### Receipt, issue, and return

- A receipt has a supplier when one is chosen. It does not take a job or a recipient.
- An issue needs a job number and a recipient, and cannot be more than the quantity on hand.
- A return needs a job number and who returned it. If that job already has issues, the return cannot exceed what is still returnable. A return is still allowed when the job has no issue.
- The operator defaults to Jack Li and can be changed from the employee list.
- Posting the same movement twice within a few seconds is rejected.
- A posted receipt, issue, or return can have its quantity corrected. The new quantity follows the same rules as posting: a positive number, whole units where the unit requires them, and at most two decimal places otherwise. Stock changes by the difference in one database step. A receipt or a return adds the difference to the shelf it was placed on. An issue takes the difference back off that shelf. A movement with no location, including a receipt that was never put on a shelf, changes the stock book only. That is the same place the stock went when it was posted. The correction is refused when a shelf would go negative, when an issue would pass the quantity on hand, or when a return would pass what that job can still take. The note gains a line such as "Qty corrected 30 -> 25 on 9 Dec 2026 by Jack Li". Names, SKUs, prices, and other shelves are left as they are. Later movements keep their own quantity. Their stored before and after amounts shift by the same difference so the running balance stays one book. If the goods have since been moved to another shelf, the original shelf may no longer hold enough, and the correction is refused.

## Phone and app behaviour

- The large title scrolls away. A compact title pins after a short scroll. The logo lives in More, not in a separate band.
- The capsule and Scan hide after a downward scroll, and return on an upward scroll, at the top, at the end of the list, when the route changes, or when the keyboard closes. They hide while a form, sheet, or the keyboard is open.
- Every screen scrolls with a finger, including an open item and its Specs. The page is not locked, and Specs grow to show every row. Pull to refresh runs only when that screen is already at the top and the finger pulls down. It does not cancel a scroll. Lists keep padding under the capsule.
- On an opened Fold, the list stays fully visible beside the item, the item's hero and specs scroll together above the action pills, and the side rail scrolls so every section can be reached. Item tabs are not sticky, so nothing shows through them.
- On a computer, the top bar is solid white and covers the margin above the card, so a scrolled row never shows through that bar or above it. The search and filter bar sticks under the top bar with a solid background, and the column header sits against that stack with no gap. Wide tables scroll sideways inside the table.
- Receipts record that goods we ordered have arrived. The PO number, job, and who ordered it are required. The supplier, location, packing slip note, and photo are optional. Location is where the goods were put. It is not written into the packing slip note. When it is set, the receipt card shows a LOCATION section immediately after the packing slip. Search matches that location. Nothing is added to stock, and the map is unchanged. Each row uses the same supplier initials tile as Orders Sent. A small badge shows who ordered it when the tile is the supplier. If there is no supplier, the tile is the orderer and the badge is left off. The row keeps the PO, the job, the address, a Received pill, and a short date.
- A return needs who brought the goods back and which job. The PO number is optional. A return adds the quantity back to stock, and it does not store a supplier.
- Tools records equipment signed out to a person, such as a scissor lift. It is not stock, and marking it returned does not post a movement.
- Lists clear the capsule: bottom padding is the capsule height plus 16px plus the safe area. Common items on the dashboard are at most four rows, with See all. Material names wrap to two lines in lists and three lines on an item, so the size is not cut off.
- On a phone, the order action buttons sit in a bar above the capsule. Record a chase, Mark confirmed, Mark delivered, Cancel, and Edit stay clear of the bar.
- The Android window has no native title bar. The status bar is transparent and uses the page background in light and dark. An open item shows its name in the hero, and again in the top bar only after you scroll. The opened Fold rail keeps its spacing and scrolls, with a more control when further sections are below, until the last section is on screen. In dark mode it is a tonal step from the page with no light edge.
- Pull down at the top of a list. The list moves as one block. A disc sits under the top bar and spins only while the refresh runs. Inventory and the map reload.
- Item screens are portaled to the page, opaque, and cover the list. Sheets and dialogs on the phone are full screen.
- Android 14 and newer get predictive back. At the dashboard the system can leave the app. On an item, the pane follows the finger.
- Dark mode is near-black (`#0B0C0E`) with filled cards (`#1C1D21`). Light mode is `#F6F6F8` with white cards. There is no idle animation. Motion is transform and opacity, and it stops when the document is hidden or the user prefers reduced motion.

## N60B scanner

The scanner engine is typically a Honeywell N6703 or N6602 (some units use Newland). Two side keys and a pistol-grip trigger are hardware keys.

The Android app listens for broadcast results, including:

- `android.intent.ACTION_DECODE_DATA` / `barcode_string` (Blovedream default)
- scanner-service, Newland, iData, SEUIC, Zebra, and Honeywell extras

The Scan button starts the engine when a scanner package is present, otherwise the camera, otherwise a typed code. A unique match on a form fills that form. Otherwise the code opens the item. Web builds keep the keyboard wedge: a fast burst of keys and Enter.

## Architecture

React 19, TypeScript, Vite, Tailwind CSS v4, Base UI, and `@supabase/supabase-js`. The Android shell is Capacitor 9. The package id is `com.czair.warehouse`. `minSdk` is 29 (Android 10). `compileSdk` and `targetSdk` are 37 (Android 17). The window is edge to edge.

Supabase project: `https://vpsemuqatdafmezsawbe.supabase.co`. The native iPhone app in `ios/` talks to the same project with the publishable anon key. It does not ship a service role key.

| Table | Role |
| --- | --- |
| `categories` | `id`, `name_zh`, `name_en`, `parent_id`, `sort_order` |
| `suppliers` | `id`, `name`, `contact`, `notes` |
| `materials` | `id`, `sku`, `cz_code`, `name_en`, `category_id`, `unit`, `min_stock`, `active`, `specs`. Specs keep sizes and dimensions. Supplier, brand, and price are not stored there. `unit` is one of piece, set, unit, roll, bottle, box, pair, pack, length, metre, kg, litre, or sqm. |
| `supplier_products` | supplier code, name, `price_ex_gst`, currency `AUD`. This is the only place supplier, supplier code, and price live. |
| `stock_movements` | type, quantity, before and after, operator, job, recipient, supplier, supplier code, unit price ex GST, placement mode, placement quantity, PO number, reference, notes, location |
| `restock_log` | one row each time a material is flagged. `restocked_at` stays empty while it is on the Low stock list, and is filled when it is marked restocked. That open row is the flag. |
| `employees` | name, active, sort |
| `app_settings` | `last_operator`, `common_items` |
| `storage_locations`, `material_locations` | map cells and what sits in them |
| `supplier_orders` | PO number, supplier, job, site address, items, required delivery, reply-by, status (`awaiting_reply`, `confirmed`, `partial`, `delivered`, or `cancelled`), chase count, last chased time, and notes. These rows are not materials and do not change stock. |
| `service_part_receipts` | Spare parts from a manufacturer: PO number, manufacturer, received date, job, who received them, and notes. Not warehouse stock. |
| `service_part_lines` | Part name, part number, and quantity for one service-part receipt. |
| `po_receipts` | PO number (unique), supplier, job number, who ordered it, site address, received date, operator, packing-slip items, slip or invoice note, optional `location` (where the goods were put), and an optional packing-slip photo in the `packing-slips` bucket. These rows are not materials and do not change stock. |
| `tool_checkouts` | tool name, employee, checked out at, optional job, returned at, note, operator. These rows are not materials and do not change stock. |

Pack is a whole number, listed after pair. The screen shows pack, the same way it shows box. The plural is packs. Adding the unit does not change a stored name, stock count, SKU, price, map quantity, or movement. A stored unit that is not in this list still loads: the catalogue opens, and the screen shows that unit text as it is stored.

Row level security is on. `anon` and `authenticated` can read and write these tables. That is the current open policy. `supabase/authenticated-only.sql` is the later lock-down and must not be run until login exists.

One insert into `stock_movements` is the stock book. A before-insert trigger locks that material, sets `before_qty` from the latest `after_qty` (0 when the material has no movements), and sets `after_qty` from the quantity. A receipt or a return adds. An issue subtracts, and is refused when the result would be negative. Figures sent by the browser are replaced. An after-insert trigger, in the same transaction, does three more things. A receipt that names a supplier updates `supplier_products` for that material, supplier, and supplier code (or adds one link when no code was entered). When `location_code` is set and `placement_mode` is `adjust`, the shelf cell gains the quantity for a receipt or return and loses it for an issue. `set` writes `placement_qty` onto the cell, which is how a stocktake records the count. `none` leaves the cell alone. A missing `placement_mode` is the same as `none`, so the previous app does not move the cell twice. The current app sends `adjust`, `set`, or `none` on every insert. A stock-count write-down is an issue with an empty job and recipient and the reference `Stocktake out` or `盘点出库`. A cell that lands on 0 is removed. A cell that would go negative refuses the whole insert. The trigger also stores the operator on `app_settings.last_operator`. Supplier code and price stay on `supplier_products`. They are not written into `materials.specs`. `restock_log` is not part of this insert. Old movement rows are not rewritten. The new checks on the new columns are `NOT VALID`.

Correcting a quantity calls `correct_movement_quantity`. It is one transaction. The movement's quantity, its after quantity, and, when the original post used `adjust` or `set`, that same shelf, all change by the difference between the new quantity and the old one. An issue applies the difference in the opposite direction. `placement_mode` `none`, or a blank location, does not write a shelf row. A receipt posted with no location is corrected in the stock book only. The function runs as the caller, so the same open `anon` policies that allow posting also allow the correction. It does not change material names, SKUs, prices, other shelves, or the quantity on any other movement.

The movement page can record a supplier code and a unit price ex GST on a receipt. Those fields start from the supplier's current offer. The database is what gets stored.

The SKU and the CZ code are the same value, shaped `CZ` plus digits (`CZ00001`). A new material gets the next code from `materials_cz_code_seq`. Search matches that code, the English name, the Chinese name, and a supplier barcode. Several words match in any order, and `-`, `&`, `/`, and parentheses stay part of the word. The inventory list still opens on materials that have had a movement.

## Develop

```bash
npm install
npm run dev          # local site
npm run typecheck
npm test             # unit tests
npm run audit:phone  # Playwright, mocked Supabase, port 5175
npm run build        # GitHub Pages, base /czairwh/
CAPACITOR=1 npm run build && npx cap sync android
```

Node 22. The phone audit must not write to production. `e2e/mock.ts` answers Supabase in memory.

GitHub Pages deploys from `.github/workflows/deploy.yml` on a push to `main`. The APK workflow `.github/workflows/android-apk.yml` also runs on `main` and replaces `apk-latest`. Pull request checks are Docs and Phone. `.github/workflows/ios.yml` runs when `ios/` changes: a Mac builds the SwiftUI app for the iOS Simulator without signing, runs the unit tests, and uploads screenshots. The simulator uses the in-memory fixture, not the live catalogue. `.github/workflows/android-emulator.yml` is manual only (`workflow_dispatch`). It boots an API 34 emulator, installs the debug APK, and uploads light and dark screencaps for a phone, a fold-sized display, and a 720×1440 PDA. It does not run on pull requests and does not block a merge.

## Release checklist

1. Update this file and `CHANGELOG.md`.
2. `npm test` and `npm run audit:phone` pass.
3. The Docs and Phone checks are green. The emulator smoke is started by hand from the Actions tab and is not a pull request check.
4. Merge to `main`. Pages and `apk-latest` follow that merge.

## Design

The app uses a light Apple-style layout: canvas `#f5f5f7`, white rounded cards, a large bold page title, a blurred sidebar and top bar, and the accent `#0071e3`. Phone keeps the large title and a full-width bottom tab bar with labels, plus tap targets of at least 44px, for the iPhone home-screen app and the N60B scanner. The bar does not keep a hidden tooltip timer. On a phone, Products search fills the row and Scan sits inside it; on a computer that search is the top bar. Suppliers open as a directory beside the selected supplier's prices. Stock rows do not show reorder status. The restock flag is still the button on the row, and the Low stock page lists what is flagged. Desktop from 1024px keeps the sidebar. The top bar, the toolbar, and a table's column titles are one opaque stack on every page. The viewport is the only scroller, so a row cannot paint through that stack. A wide table scrolls sideways on its own. Dashboard, orders, and receipts use the same white card.

## Troubleshooting

- The site is empty or shows a load error: the Supabase project is unreachable, or a required column from `supabase/migrations` has not been applied.
- A scan does nothing on the N60B: Scan Setting is still in keyboard mode, or the broadcast action and key do not match Scanner settings.
- The install is blocked: unknown apps are not allowed for the app that opened the APK.
- An issue is refused: the job is blank, the recipient is blank, the quantity is above the quantity on hand, or the chosen cell does not hold that much. The database message is the one shown.
- Phone screenshots in CI use the in-memory fixture. They are not the live catalogue.
