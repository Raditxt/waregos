# 15 — API bisa menolak bayar ulang yang penjualannya sudah tersimpan

Status: needs-triage
Type: bug
Blocked by: None
Lingkup: API (`transactions`), tanpa migrasi

## Masalah

`TransactionsService.create` mencari kunci idempotency dulu, baru membaca stok dan harga di dalam transaksi database.
Kalau kiriman pertama tersimpan di antara kedua langkah itu, kiriman kedua dengan kunci yang sama membaca stok yang sudah
berkurang dan dibalas `400 Stok ... tidak cukup`, padahal penjualannya masuk. Terbukti di lokal (1 Jan 2027, stok tinggal
1): selalu terjadi kalau urutannya dipaksa, dan 1 dari 150 kali tanpa dipaksa.

Ini bisa terjadi walaupun tombol ditekan sekali, karena browser bisa mengirim ulang POST sendiri (bukti di tiket 09).

Web sudah menanganinya (tiket 01, `apps/web/src/lib/checkout.ts`): setiap penolakan 400/404/409/422 dikirim sekali lagi
dengan kunci yang sama, di bayar pertama maupun saat mengulang. Keranjang baru bisa diubah kalau kiriman kedua juga
ditolak.

**Sisa risiko, diterima untuk v1.0.0:** kiriman pertama masih berjalan saat harga atau stok diubah dari perangkat lain.
Kedua kiriman ulang bisa ditolak sebelum kiriman pertama tersimpan. Keranjang lalu terbuka, kasir membayar dengan harga
baru dan kunci baru, dan penjualan tercatat dua kali.

## Masalah kedua: error database dibalas 400

`catch` di `POST /api/transactions` (`transactions.route.ts`) mengubah **semua** error selain harga berubah menjadi
`400 TRANSACTION_FAILED`, termasuk error Prisma (koneksi putus, transaksi kehabisan waktu). Akibatnya:

- Web membaca 400 sebagai penolakan isi transaksi. Kalau database gagal di kedua kiriman setelah autentikasi berhasil,
  keranjang terbuka walaupun penjualannya mungkin sudah tersimpan.
- Kasir bisa melihat pesan teknis Prisma.

Ditemukan dari membaca kode, belum dipaksa terjadi. Kalau database mati total, autentikasi gagal lebih dulu dengan 500,
jadi keranjang tetap terkunci.

## Usulan

Sebelum membalas 4xx untuk request yang membawa `idempotencyKey`, cari kunci itu sekali lagi. Kalau ada, balas transaksi
yang tersimpan (200), seperti yang sudah dilakukan untuk `P2002`.

Ini menutup kasus stok terakhir, tapi **belum** menutup sisa risiko di atas: kalau kiriman pertama belum tersimpan,
pencarian kedua juga tidak menemukannya. Untuk itu kiriman berkunci sama harus saling menunggu, misalnya dengan advisory
lock per kunci (pola yang sama dipakai hutang per pelanggan) sebelum kunci dicari.

Untuk masalah kedua: buat kelas error bisnis untuk transaksi (pola `PurchaseError` di `purchases.route.ts`). Hanya error
itu yang dibalas 400; sisanya dilempar ke penangan global supaya menjadi 500.

## Acceptance

- [ ] Kiriman kedua yang membaca stok setelah kiriman pertama tersimpan dibalas 200 dengan nota yang sama.
- [ ] Kiriman kedua yang datang saat kiriman pertama masih berjalan, lalu harganya berubah, tidak dibalas 409.
- [ ] Stok yang memang kurang tetap dibalas 400.
- [ ] Error database saat menyimpan penjualan dibalas 500 dengan pesan umum, bukan 400.

## Comments

- 2027-01-01: dibuat dari pengerjaan tiket 01 (API mati di web).
