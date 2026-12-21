# 03 — Skema: tabel kemasan + kolom snapshot

Status: ready-for-agent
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

- [ ] `npm run db:migrate -w @waregos/database` di localhost (baris `Datasource` = `localhost:5432`, dicatat di Comments)
      membuat satu migrasi baru; tidak ada `UPDATE`/`DELETE` di SQL-nya.
- [ ] Insert manual yang melanggar tiap `CHECK` ditolak Postgres (3 percobaan, dicatat).
- [ ] Data lama: jumlah baris `products`, `transaction_items`, `purchase_items` sama sebelum dan sesudah migrasi.
- [ ] `npm run typecheck -w @waregos/api` dan `cd apps/web; npx tsc --noEmit` lulus.

## Comments
