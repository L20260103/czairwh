# Changelog

The live site and `apk-latest` update only when a pull request is merged to `main`.

## Unreleased

- There is a native iPhone app in `ios/`. It reads the same stock book, and the screens follow the phone layout: products with search and a category filter, item detail with on-hand and shelf locations, receipt, issue, and return, history, reorder, and orders (All, Awaiting reply, Confirmed, Chased, Partial, Delivered), plus the map, PO receipts, tool checkouts, and service parts. An issue needs a job number and a recipient, and cannot pass the quantity on hand. A return needs a job number and who returned it, and stays within what that job can still take unless the job had no issue. The operator starts as Jack Li. A repeat of the same movement within 30 seconds is rejected. Reorder status is only on Reorder. A movement writes the stock book and does not change names, SKUs, prices, shelf quantities, or older movements. Tests and the Mac workflow use mock data and do not write to the production database. Installing on a phone needs an Apple Developer account, the bundle id `com.czair.warehouse.ios`, signing with your team, and TestFlight when the build is for other people.
- Dashboard, Orders, Receipts, Scanner, Low stock, and product details use the same white card and hairline as the catalogue. No names, stock, prices, or movements were changed.
- The sticky top bar was leaking on every page for the same reason. `main` used `overflow-x: clip`, and several cards used `overflow: hidden`. Either one is a scroll container, so the toolbar and the column titles stuck inside that box instead of under the top bar. Their offset is the top bar's height, so they sat on the first rows, and the gap under the real bar showed the rows. The phone and dark styles also forced the toolbar to a transparent background. The sidebar and the bottom bar were translucent and used backdrop blur, which makes another stacking context. Each page set its own z-index, and the cover strip above the bar was 0px tall. The viewport is now the only scroller. `main` does not scroll, so a sticky offset is not applied a second time. Setting `overflow-x: clip` on the document made this browser clip vertical scrolling as well, so that rule stays off the document. A wide table can still scroll sideways. The product toolbar sits above the supplier list, so a supplier name does not cross the toolbar. Every page uses one stack: an opaque cover strip, an opaque top bar, an opaque toolbar, and an opaque column title, in that order. A phone list keeps equal side margins, and the quantity stays inside the card. Names, stock, prices, and movements are unchanged.
- Products, Suppliers, Categories, and Employees follow the approved renders: one inset list, a split supplier directory, and the same type scale. Common uses that list on a phone. Receipt, issue, and return share one segmented control. Search on Products stays in the top bar on a computer and fills the row on a phone, with Scan inside the field. Names, stock, prices, and movements are unchanged.
- The phone tab bar build no longer keeps unused tooltip state, so the site can deploy.
- Phone navigation is a full-width tab bar with labels, and product lists sit in one rounded card. Search, filters, and the stock pages use the same Apple spacing. Tap targets on the phone bar are at least 44px. Reorder status stays off stock rows.
- The interface is the approved Apple-style layout on every page: grey canvas, white cards, large titles, a blurred sidebar and top bar, and a blue accent. Phone layout stays first, with the same bottom bar and large tap targets. Stock rows do not show reorder status. The restock flag button stays, and it writes the restock log rather than the material row. Names, stock, prices, and movements are unchanged.
- On a computer, scrolling Common, Products, or History no longer leaves a product row above the top bar or showing through it. The top bar is solid white, and the margin above the card is covered, so the column header stays stacked against the bar. Phone layouts are unchanged.
- A material can be counted in packs. Pack is a whole number, shown as pack, and it is listed after pair. No name, stock count, SKU, price, map quantity, or movement was changed.
- A stored unit the app does not know yet no longer stops the catalogue from opening. The screen shows that unit as it is stored.
- A posted receipt, issue, or return can have its quantity corrected from History, or from a product's History tab. Stock changes by the difference in one step, including a receipt that was not put on a shelf. The note records the old quantity, the new quantity, the date, and the operator. A correction that would make a shelf negative, issue more than is on hand, or return more than the job can still take is refused.
- 27 Vic Air Supply insulated branch fittings are in the catalogue (CZ04437 to CZ04463): single-size and multi-size BTOs, double BTOs (DBTO) and one Y branch, each with stock 0. Their Vic Air code and price are only on the Vic Air offer. Seven new categories under Fittings follow Vic Air's own groups: Branch Take Off Insulated (BTO) with Multi BTOs and Size Specific BTOs, Double Branch Take Off Insulated (DBTO) with Multi DBTOs and Size Specific DBTOs, and Y Branch Insulated. No existing item or category was moved, renamed or deleted.
- Added 8 Vic Air Supply vents and neck adaptors (CZ04429-CZ04436) with supplier offers; moved the CZ code counter to the highest code in use.
- Supplier, supplier code, and price now live only on each supplier offer. The old copies of brand and price-book text are no longer kept on the material. The unused material location field is gone; the shelf is the warehouse map. Whether something needs restock is the latest open restock note, not a separate tick on the material.
- Saving a receipt, issue, or return is one insert. The database sets the quantity before and after, updates the supplier offer and the shelf cell, and remembers the operator. The shelf changes only when the insert says `adjust` or `set`. An insert that leaves placement mode empty does not move the cell, so the previous site can stay live. A stock-count write-down can be stored as Stocktake out or as 盘点出库. A receipt can record the supplier code and the unit price ex GST, filled in from the current offer. Older stock, names, prices, and movements are left as they are.
- The top search finds any active material, including ones that have never been stocked. Words can be in any order, so "tee 15", "AC&R drain 20mm", and "D/enc socket" match. The same match is used on Inventory, Stock, the map, and the other material searches. The inventory list still opens on materials that have had a movement.
- A chased order that is still awaiting a reply moves to Chased and leaves Awaiting reply. Marking it confirmed, partial, delivered, or cancelled takes it off Chased. One tap records one chase. The button says Chase recorded and ignores another tap for a short moment.
- Partial is a status for an order that was only partly delivered, such as a backorder. Mark partial sets that status. Mark delivered remains when the rest arrives. Partial has its own filter and is not listed under Awaiting reply, Confirmed, or Chased. The status check now allows `partial`. No existing order rows are changed.
- Record a chase stores the time and adds one to the chase count. The order shows that on the detail and on the card, and a short confirmation appears. On a phone the action buttons sit above the bottom bar, so the tap reaches Record a chase.
- Orders has a Chased filter. Recording a chase stores the time and the count on the order, and the phone action buttons sit above the bottom bar.
- A purchase-order receipt has its own Location field. The card shows a LOCATION section after the packing slip, and only when a location was entered. Shelf locations are not written in the packing slip note. Nothing is added to stock.
- The emulator smoke stays a manual Actions run. Pull request checks are Docs and Phone.

- The opening screen is white with the Coolzone logo on its own. The blue page, the dark box, and the loading bar are gone. The phone app and the iPhone home-screen launch use the same white. The Android launch colour is one the build tools accept.
- Product cards no longer cover the Load more button. The list scrolls to the end, and the button sits under the last card, clear of the bottom bar. Stock and supplier lists use the same pattern. The check uses tall cards that show a supplier and both GST prices.
- Receipt rows use the same supplier initials tile as Orders Sent. A small badge shows who ordered the goods, and the row is marked Received. When the tile is already the orderer, the corner badge is left off.

- An iPhone reads the barcode from the rear camera. The extra reader loads only on phones that do not have one built in. Android and desktop keep the built-in reader.
- The docs check can see the pull request against main again. The long emulator drive is started by hand, so a dropped page marker does not email a failed pull request.
- The live site can be added to an iPhone home screen from Safari. The name is Coolzone WH. The rear camera opens from the scan button and reads the barcode.
- The Orders segment indicator sits on the selected half, including when Receipts is opened directly. Both segments use the same one-line subtitle.
- Orders is one menu entry. A segment switches between Orders Sent and Receipts, and the address remembers which one. The old receipts address opens Receipts.
- Order cards keep a 22px corner on every width. A due time of midnight shows the date only.
- An order is Overdue only when its required delivery has passed and it is still open. A missed reply on a future delivery is Reply late. List cards open the detail, where the actions stay.
- Orders cards show where the delivery goes, the supplier, the items, the status, and who ordered it. The heading due time is the required delivery. Job, reply notes, and chase history sit under More details.
- Receipts History rows keep the same facts, with the date and chevron at the right edge of each card.
- The sideload APK opens the live site on each launch, and uses the copy packed inside it when that site cannot be reached. One install picks up later UI changes. The emulator checks that launch, then drives the copy packed in the pull request.
- The opened Fold rail keeps its spacing and scrolls. A more control shows there are further sections, and scrolling brings the last one on screen.
- Services records spare parts received from manufacturers. A delivery can have several parts, and nothing is added to stock.
- Orders follows up supplier orders. The list is sorted by how soon a reply is due, and an overdue reply is marked. Nothing is added to stock.
- The warehouse map keeps the whole “Emergency exit” label on screen, including the phone’s first view, and at Fold and desktop widths.
- Bay L level 3 draws as one wide cell, L1-3 + L2-3 · Grilles, noted with the grille PO numbers. L1-3 and L2-3 stay separate location codes, and nothing is added to stock.
- K1-3 notes “2 x Daikin FBA85BVMA”. No material or stock movement was added.
- Prices are labelled ex GST. Each price also shows the inc-GST amount at 10 percent, rounded to the cent. Stored prices are unchanged.
- Receipt rows show the job and who ordered it, with a short date that fits the phone. The search field uses the full width. The map count says “1 location” when there is one.
- The warehouse map has bay M under Pipe Area and above G. S4 sits to the left of S1. G, H, and M each have four levels, including G1-4, G2-4, H1-4, H2-4, M1-4, and M2-4. K1-2 and K2-2 draw as one cell, K1-2 + K2-2 · 100mm black pipe, noted “3 rolls, not in stock”. L1-1 is noted “Profix electrical materials · not in stock”. Existing codes and stock are unchanged.
- Every page scrolls with a finger again. An open item is one scrolling sheet, Specs show every row at full height, and a pull down no longer cancels the scroll.
- Receipts and tool checkouts use the same rows as Common.
- A receipt needs the PO number, the job, and who ordered it. The supplier, note, and photo stay optional, and nothing is added to stock.
- A return needs who brought it back and the job. The PO number is optional, the supplier stays empty, and the quantity goes back into stock.
- Tools can be signed out to a person and marked returned later. A checkout is not a stock movement.
- The packing slip photo control is a tonal button with a preview, and every field in the receipt and tool forms uses the same filled style.
- A delivery is recorded as a purchase order receipt. It does not enter stock, and it is not issued to a job.
- Receipts lists the newest delivery first and can be searched by PO, job, supplier, or address.
- The three existing custom deliveries are the first rows: PO14931 for JB13037, PO14859 for 33 King St, Camberwell, and PO14864 with packing slip Doc 10985.
- Custom items is removed from the navigation and from the database.
- Receipt cards use the same corner radius as other cards. Dates are entered and shown as day/month/year. Record PO received opens as a sheet, with filled fields and Save and Cancel at the bottom.

## Pull request 72

- The opened Fold rail fits every destination on the short unfolded screen. It still scrolls when the window is shorter than the list.
- Page content no longer fades in, so the title stays solid.

## Pull request 70

- Custom-made pieces can be received against a PO number without becoming products. They have their own list, and can later be issued to a job.

## Pull request 69

- Desktop search and filter bars sit fully above the first line. Inventory's count and the warehouse map's location count are no longer hidden under them.
- Opening Stock, Receipt, Issue, or Return no longer focuses the search box, so the keyboard does not cover the form and the page can scroll.
- Item tabs scroll with the page, so spec rows never show through them. On an opened Fold the detail column scrolls as one piece, and the list keeps a gutter beside the pane.
- A finger can scroll every screen. Pull to refresh only takes over a deliberate downward pull from the top, so it no longer cancels a normal scroll.
- Material names wrap to two lines in Common, Recent, Products, Stock, and search results, and to three lines on the item hero, so the size stays visible.
- The opened Fold rail has no light edge in dark mode and uses a map pin.
- An item name stays in the hero until the page scrolls, and common items read as rows with a quantity and a chevron.

## Pull request 65

- The Android activity uses a NoActionBar edge-to-edge theme, so the native title bar no longer sits above the page.
- Common items on the phone dashboard are truncated rows, at most four, with a See all link above the capsule.
- Item detail keeps Min and location as chips, puts the last movement on its own line, and gives Receipt, Issue, and Return a solid bar.

## Pull request 64

- Phone home leads with the stocked count, restock, today, recent movements, and common items.
- Product rows are a dense list. Item detail covers the list. Actions are tonal pills.
- Launcher and PWA icons are the Coolzone triangle only, with an adaptive monochrome layer.
- Android emulator smoke runs on pull requests.
- The release build uses the optimized ProGuard defaults required by Android Gradle Plugin 9.
- Emulator builds paint the WebView in software so screencaps are not black, and the smoke waits for the first frame.
- The splash screen centres the Coolzone mark instead of tiling the wordmark.
- The Android launch theme no longer uses a bitmap as the default view background, so the mark cannot tile behind the page title.

## Merged

1. Restore the app from the original single file and publish GitHub Pages.
2. Move stock onto a shared Supabase project.
3. Fix category sort and add the pair unit.
4. Make material location optional.
5. Add the length unit.
6. Page the shared catalogue so it is not stuck at 1,000 rows.
7. Remove the favicon 404.
8. Compact supplier cards and page their products.
9. Remove the assumptions page.
10. Show material specs in the catalogue, search, and CSV.
11. Inventory shows materials that have been stocked.
12. Low stock applies to installation consumables and their children.
13. Edit the text of a movement after it is posted.
14. Pick the operator and recipient from the staff list.
15. Replace the trial banner with the Tradify link.
16. Page the product catalogue and act on a row.
17. Keep list filters stuck under the top bar.
18. Keep long names and dialogs readable on a narrow screen.
19. Default the operator to Jack Li and leave the recipient blank.
20. Remove the old restock badge and keep the low-stock calculation.
21. Add the warehouse map.
22. Store a quantity in a cell and move stock there.
23. Let an empty cell hold only a note.
24. Keep the map and the stock total in step.
25. Open the pipe area and place materials there.
26. Show the app in English.
27. Collapse categories to the top level.
28. Show materials when a category is expanded.
29. Show every material in a category branch.
30. Set the supplier when a map cell records a receipt.
31. Limit a supplier's categories to the products it sells.
32. Remove the recent chips from Products.
33. Taller category rows, and rename Catalogue to Products.
34. Lock map cell I1-1 as the recycling bin.
35. Match supplier codes in search.
36. Use one Name field for materials.
37. Show full paths in category menus.
38. Group products by supplier and compare prices.
39. Add Coolzone barcodes, scanning, and labels.
40. Use the Coolzone code as the material SKU.
41. Show the job and who returned the goods on recent history.
42. Require who returned the goods.
43. Use one box to scan or search.
44. Allow a return when the job has no issue.
45. Remove the shared-figures notice from the dashboard.
46. Show supplier product lists and opt-in price comparison.
47. Stop sticky table headers covering the first row.
48. Add Common for starred items.
49. Place Common under Dashboard.
50. Build the Products tree from the category table.
51. Restyle the light theme in Coolzone colours.
52. Put low stock in the dashboard figures.
53. Add a manual Low stock list with restock history.
54. Enlarge the dashboard quick actions.
55. Make the phone and the opened fold work like an app.
56. Hide the dashboard introduction on the phone.
57. Lock phone scrolling behind an open item and add the Android shell.
58. Fix the Android APK build.
59. Find the Android SDK tools on the APK builder.
60. Point the APK build at the runner SDK.
61. Remove filler copy.
62. Keep secondary detail closed on the phone.
63. Add motion and finish the Android shell.
64. One UI phone home, floating capsule, Android 17 target, and this document.
