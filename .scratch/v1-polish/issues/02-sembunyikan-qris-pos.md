# 02 — Sembunyikan opsi QRIS dari POS

Status: resolved
Type: task
Blocked by: None
Jadwal: 2026-12-14 (bersama G1-05)
Keputusan: 2026-12-02, QRIS (manual maupun Midtrans) keluar dari lingkup v1; 2026-12-22, API ikut menolak QRIS dan baris QRIS di closing dihapus

## What

QRIS tidak dipakai di v1, jadi kasir tidak boleh bisa memilihnya dan API tidak boleh menerimanya.

- API: `createTransactionSchema` hanya menerima `CASH` dan `DEBT`. `QRIS` dan `TRANSFER` ditolak 400 "Metode pembayaran
  tidak valid". Cabang QRIS di `transactions.service.ts` dihapus.
- POS (`apps/web/src/app/pos/page.tsx`): hapus QRIS dari pilihan metode bayar, beserta state konfirmasi, validasi, dan
  barisnya di struk. Tunai dan Hutang tidak berubah.
- Penutupan harian (`closing/page.tsx`): hapus baris QRIS.
- `packages/types`: `CreateTransactionRequest` jadi `CASH | DEBT`. `TransactionDto` tidak diubah.
- **Jangan** ubah `reports.service.ts`, enum `PaymentMethod` di schema Prisma, atau migrasi: nilai lama tetap valid di database.

## Acceptance

- [x] POS hanya menampilkan Tunai dan Hutang; checkout tunai dan hutang tetap jalan.
- [x] `POST /api/transactions` dengan `QRIS` atau `TRANSFER` dijawab 400 "Metode pembayaran tidak valid" dan stok tidak berubah.
- [x] Penutupan harian tidak menampilkan baris QRIS.
- [x] Tidak ada perubahan di `reports.service.ts` dan `packages/database`.
- [x] Semua perintah "Verification" di `CLAUDE.md` dan `npm run build` lulus.

## Comments

- 2026-12-23: isi tiket diganti mengikuti keputusan 2026-12-22. Versi lama melarang perubahan API dan tetap menampilkan baris
  QRIS di closing kalau jumlahnya bukan 0. Alasannya: QRIS di luar v1, dan selama API masih menerima `QRIS`, penjualan QRIS
  tetap bisa tercatat walau tombolnya hilang. Produksi belum punya transaksi, jadi tidak ada riwayat QRIS yang ikut tersembunyi.
- 2026-12-23: dikerjakan di branch `feat/sembunyikan-qris`. Tes di `input-limits.test.ts` gagal dulu (QRIS masih diterima), lalu
  lulus. Semua perintah "Verification" dan `npm run build` lulus. Uji lokal dengan hasil build: POS hanya menampilkan Tunai dan
  Hutang; jual tunai dan hutang berhasil (stok 8 → 6). `QRIS` dan `TRANSFER` dijawab 400 "Metode pembayaran tidak valid", stok dan
  jumlah transaksi tetap. Breakdown closing hanya berisi Tunai dan Hutang.
- Temuan di luar tiket: `closing/page.tsx` dan `audit/page.tsx` punya `useEffect` tanpa daftar dependensi, jadi data dimuat ulang
  terus-menerus dan closing nyaris selalu menampilkan spinner. Sudah ada di `main` sejak 2026-10-30; belum diperbaiki di sini.
- 2026-12-23: PR #57 di-merge dan API dirilis ke produksi (`10e2de2`, mulai jalan 07:27 UTC, tanpa migrasi). `/health` ok, web dicek
  manual. Muat ulang tanpa henti di Closing dan Audit diperbaiki di PR #56. Tidak ada sisa.
