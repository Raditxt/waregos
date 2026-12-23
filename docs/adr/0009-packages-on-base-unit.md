# 9. Packages (box/dus) on top of a base unit

Status: accepted (2026-12-21). Grilling D16 with Raditya. Extends ADR 0001 (cost input becomes the line subtotal) and keeps ADR 0002 and 0003 unchanged. Tickets: `.scratch/kemasan-harga/issues/03`–`16`.

## Context

The shop buys many goods per dus or box and sells some of them both loose and per box. Real case: mosquito coils, 1 box = 5 pcs, sold per box and per pcs. Three facts drive the design:

- Two kinds of product: (1) bought per dus but **only** sold loose; (2) bought per dus/box and sold both loose **and** per box/dus.
- The pcs price is **not** box price ÷ size. Loose is usually dearer per unit.
- A box barcode may differ from the pcs barcode, and a box may have no barcode at all.

Code facts found before deciding (2026-12-21): a sale rejects the same product twice (`transactions.service.ts`), the POS sends `sellPrice` and the API trusts it, `price_history` holds only cost corrections, the POS has no exact-barcode scan (search then click), and a stock adjustment IN does not touch the moving-average cost.

## Decision

1. **Base unit.** Stock stays one `Int` per product, counted in `products.unit`: the smallest unit actually sold. A package has no stock of its own. Whole boxes/dus are only shown (`stock div size`), never stored, so the system does not know which boxes are opened. The POS allows a box sale whenever base stock is enough; the cashier checks the shelf.
2. **Model.** New table `product_packages` only for packages with size ≥ 2: `name`, `qty_per_package` (always in base units, no hierarchy: "dus = 40 pcs", never "dus = 4 box"), `can_buy`, `can_sell`, `sell_price` (required when `can_sell`), optional `barcode`, `is_active` (soft delete, history refers to it). At least one of `can_buy`/`can_sell` must be true. The base unit stays on `products` (`sell_price`, `barcode`) and is always buyable and sellable. No data migration for the 18 existing products. **The size is fixed once the package is created** (decided 2026-12-23): the API rejects a different `qty_per_package`; a new size means deleting the package and creating a new one, which may reuse the barcode. Reason: a sale only detects a changed price, so a box in the cart whose size went from 5 to 6 at the same price would silently deduct 6. With a fixed size, the old `package_id` is inactive and the sale is rejected.
3. **Barcode.** Unique across `products.barcode` and `product_packages.barcode`, checked in the service under one advisory lock so two saves cannot race. A box whose barcode equals the pcs barcode is treated as having no barcode. `findByBarcode` searches both tables and returns product + package.
4. **Line snapshot.** `transaction_items` and `purchase_items` gain nullable `package_id`, `package_name`, `qty_per_package`, `package_quantity`. `quantity` keeps meaning **base units** everywhere (also `stock_movements`), so stock, expiry layers (ADR 0003), dead stock and moving-average cost keep working on `quantity`. Null package columns = base unit. Changing a package later never changes history.
5. **Sale price.** `transaction_items.sell_price` is the price of the unit sold (per package for a package line); `subtotal = package_quantity × sell_price` for package lines. The **server** takes the price from the database. If the client still sends a price and it differs, the API rejects the sale with a "price changed" error; the POS keeps the cart, reloads prices, marks the changed lines and asks the cashier to confirm again.
6. **Profit.** Line profit becomes `subtotal − buy_price × quantity` (per-product revenue from `subtotal`). For old lines this equals the old `(sell_price − buy_price) × quantity`; a test proves that before the formula is switched.
7. **Sale lines.** A sale line is keyed by (`productId`, `packageId`), so "1 box + 2 pcs" is two lines. Stock is checked on the summed base quantity per product, and the error names base units ("butuh 7 pcs, stok 6 pcs"). The margin warning compares a package price with `cost × size`; the cashier still sees no cost.
8. **Purchase per package.** `purchase_items.buy_price` is the price per package as on the supplier's note, and `subtotal = package_quantity × buy_price`, so purchase totals match the note to the rupiah. The moving average (ADR 0001) takes the line `subtotal` in place of `qty × price` and is rounded once in SQL: `(stock × cost + subtotal) / (stock + quantity)`. `stock_movements.unit_cost = ROUND(subtotal / quantity, 2)`. The API rejects a package with `can_buy = false`. The pure formula moves to `@waregos/utils` and the web preview uses it. Opening stock (ADR 0002) uses the same form and rules. Expiry stays one date per line.
9. **Not packaged in v1.** Stock adjustments and counts are entered in base units only. Sales reports stay per product in base units, with no breakdown per package. Alerts are unchanged.
10. **Price history stays cost-only.** `price_history` is not changed: it remains the cost-correction history. Sell price changes of packages, and package creation and deletion, go to the audit log with details (`oldSellPrice`, `newSellPrice`, `qtyPerPackage`); `UPDATE_PRODUCT` also starts logging old and new sell price when it changes. A sell-price history (`kind` COST/SELL) is a backlog ticket without a date.
11. **Release order.** The migration is additive only (new table, nullable columns, no backfill). The API is released before the web: a merge to `main` deploys the web at once, while the API is released by hand (the 2026-11-02 incident). The API stays backward compatible with the old POS payload.
12. **Interim box products until packages are live.** _Withdrawn 2026-12-22: Raditya rejected the interim products; packages are built now and go live before 1 January 2027. The table below stays, as the list of packages to enter at release (ticket 14)._ Original text: until the feature is in production, a product that is **really sold per box** gets a separate product "X (Box isi N)" with its own price and stock in boxes, so every sale stays in the system with no code change. Opening a box for loose sale = two stock adjustments with reason `CORRECTION` and note "buka box": −1 on the box product, +N on the pcs product. When packages go live, the remaining box stock moves the same way, the price moves into `product_packages`, and the box product is deactivated. This applies only to the products listed below. A product bought per dus but sold only loose needs nothing; its opening stock is entered in base units.

### Products sold per box (filled by Raditya with Ibu before the opening stock, 27–28 Dec)

| Product (base unit) | Box / dus name | Size (base units) | Box sell price |
|---|---|---|---|
| Obat nyamuk (pcs) — example from the grilling | Box | 5 | to fill |
| _to fill_ | | | |

## Considered options

- **Editable size, with the client sending the size on each sale line** so the API can detect a change: one more field and one more error for the POS to handle, for a change that is rare. Rejected (2026-12-23) in favour of a fixed size.
- **Separate stock per package** (box stock and pcs stock, "open box" movement): matches the shelf, but needs a new movement type, cost per package and expiry layers per package. Rejected as too heavy for this shop and timeline.
- **Every unit as a package row, base included (size 1):** one code path, but moves price and barcode off `products` and touches the product form, search, barcode lookup, reports, dead stock and margin warnings at once, with a data migration days before the opening stock. Rejected.
- **Box columns on `products`** (`box_qty`, `box_price`): one level only, cannot hold dus and box. Rejected.
- **Price per base unit on package lines** (11,000 ÷ 5): keeps the old profit formula but divisions are often not whole (25,000 ÷ 6), and rounding would make report totals differ from the cash drawer. Rejected.
- **Purchase price converted to base units up front:** purchase totals would no longer match the supplier's note and the dus price would be lost. Rejected.
- **`price_history` with `kind` now:** cleaner audit, but not needed to sell packages and too much for the freeze; moved to backlog.
- Interim fallbacks rejected: editable price per cart line (any cashier could set any price, uneven per-unit prices break the daily closing, throwaway code after the freeze); selling a box at the pcs price with an informal discount (the closing is always off); recording box sales in the notebook (everything must be in the system).

## Consequences

- **Interim (accepted risk; no longer applies, decision 12 withdrawn 2026-12-22).** A stock adjustment IN does not change the moving-average cost (`stock.service.ts`): "+N pcs" from an opened box is valued at the **pcs product's current cost**, not at box cost ÷ N, and the movement's `unit_cost` is that pcs cost. Profit on loose items from opened boxes is off by the difference between the two costs. If the pcs product has no cost yet (never bought loose), `unit_cost` is empty and the POS refuses to sell it until a cost correction sets it to box cost ÷ N. The +N pcs are untracked for expiry (ADR 0003) until a purchase line covers them. The −1 box adjustment uses `CORRECTION`, which the write-off loss report does not count as a loss (`.scratch/v1-polish/issues/03`). Two products show in the POS and reports until the switch.
- Purchase lines and sale lines show "Rp50.000 / Dus isi 24", taken from the snapshot.
- `products.stock`, `min_stock` and every alert stay in base units; a stock count of "3 dus + 7 pcs" is typed as 127.
- Tiered pricing (`.scratch/kemasan-harga/issues/02`) moves to January (roadmap scope rule) and attaches to this model when it is grilled.
- Dates for building and releasing packages come from the PM and are not part of this decision (`docs/roadmap.md`).
