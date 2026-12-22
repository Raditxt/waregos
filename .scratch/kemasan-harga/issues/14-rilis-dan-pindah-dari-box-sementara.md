# 14 — Rilis kemasan

Status: ready-for-human
Type: task
Blocked by: langkah 1: 03, 04, 05, 07. Langkah 2: 08, 10, 11 (12 boleh menyusul). Pembelian per dus: 06 lalu 09
Jadwal: sebelum 1 Januari 2027 (pengecualian freeze dari PM, 22 Des); tanggal persisnya dari PM
Estimasi: 2 jam
ADR: 0009 (keputusan 11, 12)

## What

1. **API dulu**: merge PR API, lalu rilis manual (backup → `prisma migrate deploy` setelah membaca baris `Datasource`
   → ganti `API_IMAGE_TAG` → `pull && up -d`, `deploy/README.md`). Cek POS lama masih bisa menjual.
2. **Web belakangan**: merge PR web (auto-deploy Pages).
   Pembelian per dus menyusul dengan urutan yang sama: rilis API kedua untuk 06, baru merge web 09. Tidak ada migrasi baru.
3. Untuk tiap produk di tabel "Products sold per box" (ADR 0009): buat kemasan di produk pcs (isi, harga, barcode).
4. Isi kemasan untuk produk lain yang dibeli per dus (bisa dibeli saja).

## Acceptance

- [ ] Backup manual sebelum migrate ada di R2 (nama objek dicatat).
- [ ] Setelah API dirilis dan sebelum web di-merge, satu penjualan dari POS lama berhasil.
- [ ] Setelah web live: satu penjualan box dan satu pembelian per dus di produksi tercatat benar (data asli toko, bukan data uji).
- [ ] Semua produk di tabel ADR 0009 punya kemasan aktif dengan isi dan harga yang benar.

## Comments

- 2026-12-22: langkah pindah stok dari produk box sementara dihapus karena tiket 13 dibatalkan.
