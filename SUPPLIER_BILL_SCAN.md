# Scan a supplier bill into Stock

1. In a native BillMint build, open **Stock → Scan supplier bill**.
2. Take a clear, straight-on photo or select one from the photo library. Include
   the item table and headers such as Description, Qty and Rate.
3. Check each name, whole-unit quantity and unit purchase cost against the
   photo. Add missed rows and remove incorrect ones. Exact product names
   match inventory items; choose the variant if there is more than one match,
   or choose **New product**. Confirm GST for new products; enter 0 for items
   that aren't taxable. Restocking an existing variant keeps its catalog GST.
   For bill quantities in dozens, new products and inventory marked as pieces
   are counted in pieces. If the existing item's stock unit isn't known to be
   pieces, confirm whether to count it by the piece or by the dozen.
4. With a connection to BillMint, tap **Save to stock**. All rows are saved
   together. Each row creates an incoming stock transaction. A matched
   variant keeps its selling price and gets the latest purchase cost. A new
   product starts with one Default variant and its first purchase cost as the
   initial selling price; change that price in Stock when needed.

BillMint ships the Android ML Kit Latin text model in the app and uses Apple
Vision on iOS. OCR runs without an internet connection, API key, or paid
service. Only the reviewed inventory rows are sent to BillMint when saving;
the photo and OCR text are not sent. Fractional stock quantities and some
complex layouts are not recognized; check the results and correct the rows
before saving.

The OCR module is not available in Expo Go or on web. From the repo root,
run `pnpm exec expo run:android` for a native Android build with Metro (or
`pnpm exec expo run:ios` on macOS). For a local Android emulator, use
`http://10.0.2.2:8081` for both `BETTER_AUTH_URL` and
`EXPO_PUBLIC_BETTER_AUTH_URL`.

Run `pnpm test` for parser and stock transaction tests and `pnpm typecheck`
for the repository's typecheck/lint check.
