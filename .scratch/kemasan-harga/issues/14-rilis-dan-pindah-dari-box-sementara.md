# 14 — Rilis kemasan

Status: ready-for-human
Type: task
Blocked by: langkah 1: selesai 23 Des (03–07). Langkah 2: 08, 10, 11 (12 boleh menyusul). Pembelian per dus: 09
Jadwal: sebelum 1 Januari 2027 (pengecualian freeze dari PM, 22 Des); tanggal persisnya dari PM
Estimasi: 2 jam
ADR: 0009 (keputusan 11, 12)

## What

1. **API dulu** (**selesai 23 Des**, tiket 03–07): merge PR API, lalu rilis manual (backup → `git fetch` + checkout SHA →
   ganti `API_IMAGE_TAG` → `dc pull` → `migrate`, baca baris `Datasource` → `dc up -d`, `deploy/README.md`).
2. **Web belakangan**: merge PR web (auto-deploy Pages).
   Pembelian per dus menyusul dengan merge web 09. API-nya (06) sudah ikut rilis langkah 1.
3. Untuk tiap produk di tabel "Products sold per box" (ADR 0009): buat kemasan di produk pcs (isi, harga, barcode).
4. Isi kemasan untuk produk lain yang dibeli per dus (bisa dibeli saja).

## Acceptance

- [x] Backup manual sebelum migrate ada di R2 (nama objek dicatat).
- [ ] Penjualan asli pertama setelah stok awal tercatat benar. Tidak ada penjualan uji di produksi, dan merge web tidak
      menunggu penjualan ini.
- [ ] Setelah web live: satu penjualan box dan satu pembelian per dus di produksi tercatat benar (data asli toko, bukan data uji).
- [ ] Semua produk di tabel ADR 0009 punya kemasan aktif dengan isi dan harga yang benar.

## Comments

- 2026-12-22: langkah pindah stok dari produk box sementara dihapus karena tiket 13 dibatalkan.
- 2026-12-23: **langkah 1 selesai** (06:35–06:41 UTC). API produksi `712a981` → `9e9c7e1` (PR #51 dan #54, tiket 03–07).
  - Backup di R2: sebelum `waregos-20261223-063549Z.dump.age`, sesudah `waregos-20261223-063854Z.dump.age`.
  - Migrasi `20261222085838_add_product_packages` terpasang (Datasource `db:5432`), total 15 migrasi.
  - Jumlah baris sama sebelum dan sesudah: 23 produk, 0 transaksi, 0 pembelian, 0 stock movement.
  - Dari luar: `/health` 200, route kemasan 401 tanpa token. Web lama dicek manual dengan admin dan kasir.
  - Memori `api` 49 dari 256 MiB.
  - Rilis API kedua dihapus dari rencana karena 06 sudah ikut. Acceptance penjualan dari POS lama diganti dengan penjualan
    asli pertama setelah stok awal.
  - Tiket tetap terbuka: langkah 2–4 belum dikerjakan.
