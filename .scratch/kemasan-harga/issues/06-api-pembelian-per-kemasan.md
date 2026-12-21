# 06 — API: pembelian per kemasan + rumus modal rata-rata bersama

Status: ready-for-agent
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

- [ ] Test util: kasus 2 dus isi 24 @ 50.000 di atas stok lama (mis. 10 pcs modal 2.000), stok 0, modal null.
      Perintahnya ditambahkan ke Verification di `CLAUDE.md`.
- [ ] Verifikasi lokal: pembelian yang sama lewat API menghasilkan `products.buy_price` = output test, `total_amount`
      = 100.000 persis, stok +48, satu `stock_movements` dengan `quantity` 48.
- [ ] Kemasan `canBuy = false` → 400 dari API (bukan hanya disembunyikan di web).
- [ ] Payload lama tanpa `packageId` tetap berhasil dengan hasil sama seperti sebelum tiket ini.
- [ ] Layer kedaluwarsa (`expiry-layers.test.ts`) tetap lulus; typecheck API lulus.

## Comments
