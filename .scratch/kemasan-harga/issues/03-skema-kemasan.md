# 03 — Skema: tabel kemasan + kolom snapshot

Status: resolved
Type: task
Blocked by: None
Estimasi: 1 jam
ADR: 0009 (keputusan 2, 4, 11)

## What

Migrasi Prisma **aditif saja**, hanya di localhost.

- Model baru `ProductPackage` (`product_packages`): `id`, `productId`, `name`, `qtyPerPackage` (Int), `canBuy`,
  `canSell`, `sellPrice` (Decimal(12,2), nullable), `barcode` (nullable, `@unique`), `isActive` (default true),
  `createdAt`, `updatedAt`. Index `productId`.
- `CHECK` di SQL migrasi: `qty_per_package >= 2`, `can_buy OR can_sell`, `NOT can_sell OR sell_price > 0`.
- `transaction_items` dan `purchase_items`: kolom nullable `package_id` (FK ke `product_packages`), `package_name`,
  `qty_per_package`, `package_quantity`. `quantity` tetap satuan dasar.
- Tanpa backfill. 18 produk dan baris lama tidak disentuh.

## Acceptance

- [x] `npm run db:migrate -w @waregos/database` di localhost (baris `Datasource` = `localhost:5432`, dicatat di Comments)
      membuat satu migrasi baru; tidak ada `UPDATE`/`DELETE` di SQL-nya.
- [x] Insert manual yang melanggar tiap `CHECK` ditolak Postgres (3 percobaan, dicatat).
- [x] Data lama: jumlah baris `products`, `transaction_items`, `purchase_items` sama sebelum dan sesudah migrasi.
- [x] `npm run typecheck -w @waregos/api` dan `cd apps/web; npx tsc --noEmit` lulus.

## Comments

### 2026-12-22 — selesai

- Migrasi `20261222085838_add_product_packages`. Baris yang dicetak Prisma: `Datasource "db": PostgreSQL database "waregos",
  schema "public" at "localhost:5432"`. Tidak ada `UPDATE` data atau `DELETE` data di SQL-nya (kata itu hanya muncul di aturan FK).
- **Beda dari teks tiket:** `NOT can_sell OR sell_price > 0` bernilai NULL kalau harga kosong, dan Postgres meloloskan `CHECK`
  yang NULL. Kemasan dijual tanpa harga akan diterima, jadi `CHECK`-nya memakai `sell_price IS NOT NULL AND sell_price > 0`.
- FK `package_id` memakai `ON DELETE RESTRICT` (bawaan Prisma: `SET NULL`), karena kemasan dihapus secara soft delete.
- Ditolak Postgres: isi 1 (`product_packages_qty_min`), tidak bisa dibeli maupun dijual (`product_packages_buy_or_sell`),
  dijual tanpa harga dan dijual harga 0 (`product_packages_sell_price`). Barcode kembar dan hapus kemasan yang dipakai
  riwayat juga ditolak. Kemasan yang sah diterima.
- Sebelum dan sesudah migrasi: `products` 18, `transaction_items` 2.100, `purchase_items` 180, isi baris sama (md5).
- Payload POS lama masih bisa menjual setelah migrasi; kolom kemasan terisi NULL.
- Typecheck API dan web lulus; `prisma migrate diff` terhadap skema: tidak ada selisih.
