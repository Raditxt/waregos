# 05 — API: kelola kemasan, barcode lintas tabel, log harga

Status: ready-for-agent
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

- [ ] Uji API lokal (dicatat di Comments): buat Box isi 5 Rp11.000; barcode box = barcode pcs produk lain → 400;
      dua permintaan simpan barcode sama secara paralel → tepat satu berhasil.
- [ ] `GET /products/barcode/<barcode box>` mengembalikan produk + kemasan; barcode kemasan nonaktif → 404.
- [ ] Token kasir ke endpoint tulis kemasan → 403; `GET /products` dengan token kasir tidak berisi `buyPrice`.
- [ ] Ubah harga produk dasar dan kemasan → baris `activity_logs` berisi harga lama dan baru.
- [ ] Typecheck API lulus.

## Comments
