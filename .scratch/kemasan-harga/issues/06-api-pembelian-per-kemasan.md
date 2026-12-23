# 06 — API: pembelian per kemasan + rumus modal rata-rata bersama

Status: resolved
Type: feature
Blocked by: 03
Estimasi: 3 jam
ADR: 0009 (keputusan 4, 8), ADR 0001, ADR 0002

## What

- Fungsi murni `movingAverageCost({ stock, cost, quantity, subtotal })` di `@waregos/utils` (hasil dibulatkan sekali ke
  2 desimal, aturan stok ≤ 0 atau modal null = `subtotal / quantity`) + test `node:assert`.
- Baris pembelian menerima `packageId?` dan `packageQuantity`. Bila ada kemasan: kemasan harus milik produk itu, aktif,
  dan `canBuy = true` (bila tidak → `PurchaseError` "Kemasan X tidak bisa dibeli"); `quantity = packageQuantity × isi`;
  `buyPrice` = harga per kemasan sesuai nota; `subtotal = packageQuantity × buyPrice`; snapshot `packageName`,
  `qtyPerPackage`, `packageQuantity` disimpan. Tanpa kemasan: perilaku lama.
- SQL modal rata-rata di `purchases.service.ts`: ganti `qty × price` dengan `subtotal` baris, pembulatan tetap sekali.
  `unit_cost` = `ROUND(subtotal / quantity, 2)`.
- `formatPurchase` dan `/products/:id/purchase-history` mengembalikan field kemasan (untuk "Rp50.000 / Dus isi 24").
- Saldo Awal (`kind = OPENING`) mengikuti aturan yang sama.

## Acceptance

- [x] Test util: kasus 2 dus isi 24 @ 50.000 di atas stok lama (mis. 10 pcs modal 2.000), stok 0, modal null.
      Perintahnya ditambahkan ke Verification di `CLAUDE.md`.
- [x] Verifikasi lokal: pembelian yang sama lewat API menghasilkan `products.buy_price` = output test, `total_amount`
      = 100.000 persis, stok +48, satu `stock_movements` dengan `quantity` 48.
- [x] Kemasan `canBuy = false` → 400 dari API (bukan hanya disembunyikan di web).
- [x] Payload lama tanpa `packageId` tetap berhasil dengan hasil sama seperti sebelum tiket ini.
- [x] Layer kedaluwarsa (`expiry-layers.test.ts`) tetap lulus; typecheck API lulus.

## Comments

### 2026-12-23 — selesai

Diuji lewat API lokal (`[::1]:5432`), 6 dari 6 kasus lulus, dan `moving-average-cost: semua tes lulus`.

- Baris kemasan mengirim `packageId` + `packageQuantity` **tanpa** `quantity`; `buyPrice` = harga per kemasan. Baris satuan
  dasar tetap `quantity` + `buyPrice`. Campuran keduanya, atau `packageId` tanpa `packageQuantity` → 400.
- 10 pcs modal 2.000, lalu 2 Dus isi 24 @ 50.000: `total_amount` 100.000, stok 10 → 58, `buy_price` 2.068,97 = output
  `movingAverageCost`, satu `PURCHASE_IN` `quantity` 48 dengan `unitCost` 2.083,33. Sama untuk Saldo Awal (`OPENING`).
  Stok 0: modal 2.083,33.
- `canBuy = false` → 400 "Kemasan X (Box isi 5) tidak bisa dibeli". Kemasan nonaktif, milik produk lain, dan jumlah satuan
  dasar di atas 1.000.000 per baris → 400. Kasir → 403.
- Payload lama tanpa `packageId`: 12 @ 3.500 + 6 @ 3.600,50 → total 63.603, modal 3.533,50, `unitCost` 3.500 dan 3.600,50.
  Nota campuran dus dan pcs juga berhasil.
- `GET /purchases`, `GET /purchases/:id` dan `/products/:id/purchase-history` memuat `packageId`, `packageName`,
  `qtyPerPackage`, `packageQuantity` (null untuk satuan dasar).
- `expiry-layers: semua tes lulus`; lapisan kedaluwarsa dus tercatat 48 pcs. Typecheck API lulus.
