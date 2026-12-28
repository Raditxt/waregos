# 13 — Kekurangan kas yang lebih besar dari kas sistem

Status: needs-triage
Type: decision
Lingkup: ADR 0011, migrasi, API, web

Kas aktual = isi laci - uang awal laci + uang yang diambil. Hasilnya bisa negatif kalau isi laci kurang dari uang awal,
tapi API dan `CHECK` di database menolak angka negatif. Sementara ini `USER_GUIDE.md` meminta kas aktual diisi 0 dan
kekurangannya ditulis di catatan, jadi selisih yang tersimpan lebih kecil dari yang sebenarnya.

Pilihan: izinkan angka negatif, atau simpan isi laci, uang awal, dan uang diambil sebagai kolom sendiri.

## Comments

- 2026-12-28: dibuat dari review Tutup Buku. Butuh keputusan Raditya.
