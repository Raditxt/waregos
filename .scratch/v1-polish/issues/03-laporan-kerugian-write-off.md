# 03 — Laporan nilai kerugian write-off

Status: ready-for-agent
Type: feature
Blocked by: None
Jadwal: 2026-12-22
Asal: slice 7 kebijakan restock (sebelumnya "After v1" di roadmap)

## What

Admin perlu tahu berapa rupiah yang hilang karena barang kedaluwarsa, rusak atau hilang dalam satu periode.

Data sudah ada: penyesuaian stok (`POST /api/stock/adjustments`) menulis `StockMovement` dengan `reason`
(`EXPIRED`, `DAMAGED`, `LOST`, `CORRECTION`) dan `unit_cost` saat itu. Nilai kerugian satu baris =
jumlah keluar × `unit_cost`.

- Endpoint laporan baru di modul `reports`, **`adminOnly`** (ini data modal; kasir tidak boleh melihatnya).
  Parameter tanggal mengikuti laporan yang ada (batas hari zona toko, WITA) dan divalidasi dengan Zod.
- Isi: total kerugian periode, rincian per alasan (`EXPIRED`, `DAMAGED`, `LOST`), dan per produk (nama, jumlah, nilai).
  `CORRECTION` tidak dihitung sebagai kerugian; tampilkan terpisah atau abaikan, tulis keputusannya di Comments.
  Penyesuaian yang menambah stok tidak dihitung.
- Baris dengan `unit_cost` kosong (data lama) dihitung 0 dan diberi tanda "modal tidak diketahui", bukan disembunyikan.
- Web: bagian baru di halaman Laporan, hanya untuk admin.
- Read-only: tidak mengubah data pembelian atau penyesuaian.

## Acceptance

- [ ] Dengan data lokal (beberapa write-off dengan alasan berbeda), total dan rincian cocok dengan hitungan manual dari `stock_movements`.
- [ ] Token kasir ke endpoint ini → 403.
- [ ] Rentang tanggal mengikuti batas hari WITA (write-off pukul 23.30 WITA masuk hari itu).
- [ ] `npm run typecheck -w @waregos/api` dan `cd apps/web; npx tsc --noEmit` lulus.

## Comments
