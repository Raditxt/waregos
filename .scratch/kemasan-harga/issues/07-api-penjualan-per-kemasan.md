# 07 — API: penjualan per kemasan, harga dari server

Status: resolved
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

- [x] Uji API lokal (dicatat): 1 Box isi 5 + 2 pcs dalam satu transaksi → total = 11.000 + 2 × 2.500, stok −7,
      dua baris stock movement; dengan stok 6 → 400 dengan pesan satuan dasar.
- [x] `sellPrice` klien berbeda dari DB → 409 `PRICE_CHANGED`, tidak ada transaksi atau perubahan stok tercipta.
- [x] Payload persis seperti POS sekarang → berhasil seperti sebelumnya.
- [x] Hutang 2 Box isi 5 @ 11.000 → rincian di halaman hutang tampil 22.000, saldo hutang bertambah 22.000.
- [x] Token kasir: `POST /transactions`, `GET /transactions` dan `GET /transactions/:id` tidak berisi nilai `buyPrice`;
      token admin tetap melihatnya. POS lama tetap berhasil menjual dengan token kasir.
- [x] Batalkan transaksi kemasan → stok kembali +7.
- [x] Laporan (tiket 04) memberi profit benar untuk baris kemasan; typecheck API lulus.

## Comments

### 2026-12-23 — selesai

Diuji lewat API lokal (`[::1]:5432`), token admin dan kasir uji, 10 dari 10 kasus lulus.

- 1 Box isi 5 + 2 pcs (kasir): total 16.000, stok 20 → 13, dua `SALE_OUT` bersambung (20→15, 15→13). Baris box: `quantity` 5,
  `packageQuantity` 1, `sellPrice` 11.000. Batal → stok 20, `RETURN_IN` juga bersambung (13 → 20).
- Stok 6 → 400 "Stok X tidak cukup: butuh 7 pcs, stok 6 pcs", stok tidak berubah.
- Harga klien beda → 409 `{ success, error: 'PRICE_CHANGED', message, changes: [{ productId, packageId, newPrice }] }`, memuat
  semua baris yang berubah (`packageId` null untuk satuan dasar). Stok dan stock movement tidak berubah, dan kunci
  idempotency yang sama masih bisa dipakai dengan harga baru.
- Payload POS lama (kasir, tanpa `packageId`, dengan `sellPrice` dan `idempotencyKey`) → 201. 3 × 1.000,10 dibayar 3.000,30:
  total 3.000,30, kembalian 0 (dihitung dalam sen).
- Hutang 2 Box @ 11.000: rincian `{ name: "X (Box isi 5)", quantity: 2, price: 11000 }`, saldo 22.000. Halaman hutang
  menampilkan `price × quantity` (dibaca dari kodenya, tidak dibuka di browser).
- `items[].buyPrice` null untuk kasir di buat, ulang dengan kunci sama (berurutan dan paralel), daftar, dan detail. Admin
  melihat 1.800, juga saat mengulang kunci yang sama.
- Ditolak 400: baris (produk, kemasan) ganda, kemasan nonaktif, kemasan milik produk lain, kemasan `canSell = false`.
- Empat penjualan paralel (box dan pcs) pada stok 12: stok akhir cocok dengan yang berhasil, tidak pernah minus.
- Laporan per produk untuk 2 Box @ 11.000, modal 1.800: pendapatan 22.000, profit 4.000.
- Typecheck API lulus.
- **Isi kemasan yang berubah (dari code review), ditutup 23 Des:** API hanya membandingkan harga, jadi isi 5 → 6 dengan harga
  tetap akan lolos dan mengurangi stok 6. Keputusan Raditya: isi dikunci setelah dibuat (tiket 05, ADR 0009 keputusan 2).
  Diuji: menjual dengan `packageId` box lama yang sudah dihapus → 400 "Kemasan X tidak ditemukan", tidak ada transaksi, stok tetap.
