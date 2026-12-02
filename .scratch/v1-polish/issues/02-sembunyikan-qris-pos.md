# 02 — Sembunyikan opsi QRIS dari POS

Status: ready-for-agent
Type: task
Blocked by: None
Jadwal: 2026-12-14 (bersama G1-05)
Keputusan: 2026-12-02, QRIS (manual maupun Midtrans) keluar dari lingkup v1

## What

POS saat ini menawarkan tiga metode bayar: Tunai, QRIS, Hutang (`apps/web/src/app/pos/page.tsx`, `PAYMENT_METHODS`
dan checkbox "QRIS sudah diterima"). QRIS tidak dipakai di v1, jadi kasir tidak boleh bisa memilihnya.

- Hapus QRIS dari pilihan metode bayar di POS, beserta state dan blok konfirmasinya. Tunai dan Hutang tidak berubah.
- **Jangan** ubah API, enum `PaymentMethod` di schema, atau data lama: transaksi QRIS lama (kalau ada) tetap valid,
  dan `transactions.schema.ts` tetap menerima `QRIS` agar fitur ini bisa dihidupkan lagi tanpa migrasi.
- Laporan dan penutupan harian (`closing/page.tsx`) tetap boleh menampilkan baris QRIS; sembunyikan barisnya hanya
  kalau jumlahnya 0, supaya riwayat tidak hilang.
- Struk untuk transaksi lama yang QRIS tetap tampil benar.

## Acceptance

- [ ] POS hanya menampilkan Tunai dan Hutang; checkout tunai dan hutang tetap jalan.
- [ ] Penutupan harian tanpa transaksi QRIS tidak menampilkan baris QRIS; dengan transaksi QRIS lama (data lokal) barisnya tampil.
- [ ] Tidak ada perubahan di `apps/api` dan `packages/database`.
- [ ] `cd apps/web; npx tsc --noEmit` lulus.

## Comments
