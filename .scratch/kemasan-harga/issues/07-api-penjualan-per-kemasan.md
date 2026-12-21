# 07 — API: penjualan per kemasan, harga dari server

Status: ready-for-agent
Type: feature
Blocked by: 03, 04
Estimasi: 3 jam
ADR: 0009 (keputusan 4, 5, 7)

## What

- Item transaksi: `productId`, `packageId?`, `quantity` (jumlah unit yang dijual: kemasan bila ada `packageId`),
  `sellPrice?` (opsional, untuk deteksi harga berubah).
- **Harga dari DB**: `products.sell_price` atau `product_packages.sell_price`. Bila klien mengirim `sellPrice` dan
  berbeda → 409 dengan kode baru `PRICE_CHANGED` (pesan Indonesia) dan daftar `{ productId, packageId, newPrice }`.
  Kemasan harus aktif, milik produk itu, `canSell = true`.
- Kunci baris = (`productId`, `packageId`); ganda → ditolak. Produk yang sama dengan kemasan berbeda boleh.
- Cek stok pada jumlah satuan dasar **per produk**; pesan "Stok X tidak cukup: butuh 7 pcs, stok 6 pcs".
  Pengurangan atomik tetap satu `UPDATE ... WHERE stock >= total` per produk; `stock_movements` satu baris per baris jual.
- Snapshot di `transaction_items`: `quantity` dasar, `packageQuantity`, `packageName`, `qtyPerPackage`,
  `sellPrice` per kemasan, `subtotal` dihitung server. `buyPrice` tetap modal per satuan dasar.
- Batal transaksi mengembalikan `quantity` dasar (cek tidak berubah). Respons transaksi menyertakan field kemasan.
- **Kompatibel mundur**: payload POS lama (tanpa `packageId`, dengan `sellPrice` = harga DB) tetap berhasil.

## Acceptance

- [ ] Uji API lokal (dicatat): 1 Box isi 5 + 2 pcs dalam satu transaksi → total = 11.000 + 2 × 2.500, stok −7,
      dua baris stock movement; dengan stok 6 → 400 dengan pesan satuan dasar.
- [ ] `sellPrice` klien berbeda dari DB → 409 `PRICE_CHANGED`, tidak ada transaksi atau perubahan stok tercipta.
- [ ] Payload persis seperti POS sekarang → berhasil seperti sebelumnya.
- [ ] Batalkan transaksi kemasan → stok kembali +7.
- [ ] Laporan (tiket 04) memberi profit benar untuk baris kemasan; typecheck API lulus.

## Comments
