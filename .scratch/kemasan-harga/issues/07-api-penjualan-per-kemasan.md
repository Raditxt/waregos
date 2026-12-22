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
- **Rincian hutang** (`debt_transactions.items`): baris kemasan disimpan sebagai `name` = "Obat nyamuk (Box isi 5)",
  `quantity` = jumlah kemasan, `price` = harga per kemasan. Halaman hutang menampilkan `price × quantity`, jadi web lama
  langsung benar. Kalau `quantity` satuan dasar yang disimpan, 2 box @ 11.000 tampil 110.000.
- **Modal tidak bocor ke kasir**: `items[].buyPrice` di semua respons transaksi (buat, daftar, detail) = `null` untuk
  `CASHIER`, role dari DB. Bug lama, ditemukan 22 Des saat uji tiket 03.
- **Kompatibel mundur**: payload POS lama (tanpa `packageId`, dengan `sellPrice` = harga DB) tetap berhasil.

## Acceptance

- [ ] Uji API lokal (dicatat): 1 Box isi 5 + 2 pcs dalam satu transaksi → total = 11.000 + 2 × 2.500, stok −7,
      dua baris stock movement; dengan stok 6 → 400 dengan pesan satuan dasar.
- [ ] `sellPrice` klien berbeda dari DB → 409 `PRICE_CHANGED`, tidak ada transaksi atau perubahan stok tercipta.
- [ ] Payload persis seperti POS sekarang → berhasil seperti sebelumnya.
- [ ] Hutang 2 Box isi 5 @ 11.000 → rincian di halaman hutang tampil 22.000, saldo hutang bertambah 22.000.
- [ ] Token kasir: `POST /transactions`, `GET /transactions` dan `GET /transactions/:id` tidak berisi nilai `buyPrice`;
      token admin tetap melihatnya. POS lama tetap berhasil menjual dengan token kasir.
- [ ] Batalkan transaksi kemasan → stok kembali +7.
- [ ] Laporan (tiket 04) memberi profit benar untuk baris kemasan; typecheck API lulus.

## Comments
