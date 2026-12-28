# 10 — Angka Closing bisa ketinggalan sampai dimuat ulang

Status: needs-triage
Type: bug
Lingkup: API, web

Tidak merusak data: `POST /reports/closing` selalu menghitung ulang dan menolak dengan 409 kalau kas sistem berubah.

1. **Layar tidak memuat ulang sendiri.** "Closing selesai!" tetap tampil setelah ada penjualan dari HP lain, sampai
   halaman dimuat ulang. Usulan: muat ulang tanpa menghapus isian saat tab aktif lagi.
2. **GET bukan satu potret data.** `getClosing` membaca penjualan, lalu `getExpectedCash` membaca lagi. Penjualan yang
   masuk di antaranya membuat "Penjualan tunai" dan "Kas tunai dari sistem" tidak cocok. Usulan: satu transaksi
   `RepeatableRead` untuk semua query itu.

## Comments

- 2026-12-28: dibuat dari review Tutup Buku.
