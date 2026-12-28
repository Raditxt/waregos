# 09 — Bayar hutang tidak boleh tercatat dua kali di API

Status: needs-triage
Type: bug
Lingkup: migrasi, API, web

## Masalah

`POST /api/debts/payment` dan `POST /api/debts` tidak punya kunci idempotency. Web sudah mematikan tombol selama
menyimpan, tapi itu tidak menolong kalau koneksi putus setelah server menyimpan: pengguna melihat error, menekan lagi,
dan pembayaran tercatat dua kali. Pembayaran tidak bisa dibatalkan, dan kas sistem di Closing ikut terlalu besar.

Batas saldo hanya menolak kalau pembayaran kedua melebihi sisa hutang.

## Usulan

Ikuti pola `idempotencyKey` di `transactions`: kolom unik yang boleh kosong di `debt_transactions`, kunci dibuat web saat
form dibuka, dan kiriman ulang dengan kunci sama membalas catatan yang sudah ada. Butuh migrasi, jadi rilis API dulu.

## Comments

- 2026-12-28: dibuat dari review Tutup Buku. Sisi web sudah dicek: tombol ditekan tiga kali hanya mengirim satu.
