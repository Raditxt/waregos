# 05 — API: kelola kemasan, barcode lintas tabel, log harga

Status: resolved
Type: feature
Blocked by: 03
Estimasi: 3 jam
ADR: 0009 (keputusan 2, 3, 10)

## What

- Endpoint `adminOnly`: buat, ubah, nonaktifkan kemasan suatu produk (mis. `POST/PATCH/DELETE /products/:id/packages`).
  Hapus = `isActive = false`. Validasi Zod: `qtyPerPackage` Int ≥ 2, minimal satu dari `canBuy`/`canSell`,
  `sellPrice` wajib > 0 bila `canSell`. Pesan error Bahasa Indonesia.
- `GET /products` dan `GET /products/:id` menyertakan kemasan aktif (untuk kasir juga; kemasan tidak berisi data modal).
- **Barcode unik lintas `products.barcode` dan `product_packages.barcode`**: cek di service, di dalam transaksi dengan
  `pg_advisory_xact_lock` pada key tetap, untuk simpan produk **dan** simpan kemasan. Pesan: "Barcode sudah dipakai X".
- `findByBarcode` mencari di dua tabel (hanya produk dan kemasan aktif) dan mengembalikan `{ product, package | null }`.
- Audit log: `CREATE_PACKAGE`, `UPDATE_PACKAGE`, `DELETE_PACKAGE` dengan `details`
  `{ productName, packageName, qtyPerPackage, oldSellPrice, newSellPrice }`; `UPDATE_PRODUCT` mendapat
  `details { oldSellPrice, newSellPrice }` bila harga jual berubah.
- `price_history` **tidak** diubah.

## Acceptance

- [x] Uji API lokal (dicatat di Comments): buat Box isi 5 Rp11.000; barcode box = barcode pcs produk lain → 400;
      dua permintaan simpan barcode sama secara paralel → tepat satu berhasil.
- [x] `GET /products/barcode/<barcode box>` mengembalikan produk + kemasan; barcode kemasan nonaktif → 404.
- [x] Token kasir ke endpoint tulis kemasan → 403; `GET /products` dengan token kasir tidak berisi `buyPrice`.
- [x] Ubah harga produk dasar dan kemasan → baris `activity_logs` berisi harga lama dan baru.
- [x] Typecheck API lulus.

## Comments

### 2026-12-23 — selesai

Diuji lewat API lokal (`[::1]:5432`), token admin dan kasir uji, 13 dari 13 kasus lulus.

- Endpoint: `POST /products/:id/packages`, `PATCH` dan `DELETE /products/:id/packages/:packageId`. Kemasan aktif ada di
  `packages` pada `GET /products` dan `GET /products/:id`.
- Box isi 5 Rp11.000 tersimpan. Barcode box = barcode pcs produk lain → 400 `BARCODE_TAKEN` "Barcode sudah dipakai X".
  Kebalikannya (produk memakai barcode box) juga 400, saat membuat maupun mengubah produk.
- Tiga permintaan paralel dengan barcode sama (dua kemasan, satu produk), 10 putaran: tiap putaran tepat satu berhasil, dua 400.
- `GET /products/barcode/:barcode` sekarang mengembalikan `{ product, package }` (`package` null untuk barcode pcs).
  Kemasan atau produk nonaktif → 404. Setelah kemasan dihapus, barcode-nya bisa dipakai kemasan pengganti.
- Kasir: `POST`, `PATCH`, `DELETE` kemasan → 403; semua `buyPrice` di `GET /products` null.
- Audit: `CREATE_PACKAGE` null → 11.000, `UPDATE_PACKAGE` 11.000 → 11.500, `DELETE_PACKAGE` 11.500 → null, dan
  `UPDATE_PRODUCT` 2.500 → 2.750. `UPDATE_PRODUCT` tanpa perubahan harga tidak punya `details`. `price_history` tetap kosong.
- `PATCH` menilai `canBuy`/`canSell`/`sellPrice` pada data gabungan: mengirim `canSell: true` saja pada kemasan tanpa harga → 400.
- Barcode box = barcode pcs produknya sendiri disimpan null. Kalau barcode **produk** diubah menjadi barcode box miliknya
  sendiri, barcode box itu yang dikosongkan (aturan yang sama, ADR 0009 keputusan 3).
- Barcode produk nonaktif tetap terpakai (unique index di database), pesannya "Barcode sudah dipakai X (nonaktif)".
- Typecheck API lulus.
- Dari code review: menghapus **produk** sekarang ikut menonaktifkan kemasannya dan melepas barcode-nya. Sebelumnya barcode box
  produk yang dihapus tersangkut tanpa endpoint untuk melepasnya. Pesan salah tipe (mis. harga dikirim sebagai teks) juga Indonesia.
- **Keputusan Raditya (23 Des): isi kemasan dikunci setelah dibuat** (ADR 0009 keputusan 2). `PATCH` dengan `qtyPerPackage` berbeda
  → 400 "Isi kemasan tidak bisa diubah. Hapus kemasan ini, lalu buat yang baru.", tidak ada field yang berubah dan tidak masuk
  audit log. Nilai yang sama diterima, karena form web mengirim semua field. Alasannya: penjualan hanya mendeteksi harga yang
  berubah, jadi isi 5 → 6 dengan harga tetap akan mengurangi stok 6 tanpa peringatan.
  Diuji: isi sama + harga baru → berhasil; hapus Box isi 5 lalu buat Box isi 6 dengan barcode yang sama → berhasil.
