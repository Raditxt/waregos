# 09 — Hutang, pembelian, dan koreksi stok tidak boleh tercatat dua kali

Status: ready-for-agent
Type: bug
Blocked by: None
Prioritas: **sebelum kasir mulai mencatat hutang**
Lingkup: migrasi, API, web

## Masalah

Hanya `POST /api/transactions` yang punya kunci idempotency. Request tulis di bawah ini tidak punya, jadi setiap kiriman
ulang menjadi catatan baru:

| Endpoint | Kalau tercatat dua kali | Cara membetulkan sekarang |
|---|---|---|
| `POST /api/debts/payment` | Sisa hutang terlalu kecil, kas sistem di Closing terlalu besar | Tidak bisa dibatalkan |
| `POST /api/debts` | Hutang pelanggan dobel | Tidak bisa dibatalkan |
| `POST /api/purchases` (Pembelian) | Stok dan pengeluaran dobel, modal rata-rata ikut berubah | Tidak bisa diedit, hanya koreksi stok dan modal |
| `POST /api/purchases` (Saldo Awal) | Stok awal dobel | Sama seperti Pembelian |
| `POST /api/stock/adjustments` | Stok berkurang atau bertambah dua kali | Koreksi stok berlawanan |

Untuk bayar hutang, batas saldo hanya menolak kalau pembayaran kedua melebihi sisa hutang.

`POST /api/stock/cost-corrections` juga tidak punya kunci, tapi kiriman kedua dengan modal yang sama ditolak 400. Datanya
tetap benar; yang salah hanya pesannya (terlihat gagal padahal tersimpan).

## Dua cara terjadinya

1. **Pengguna menekan lagi.** Koneksi putus setelah server menyimpan, layar menampilkan error, lalu tombol ditekan lagi.
2. **Browser mengirim ulang sendiri.** Tombol cukup ditekan **sekali**. Kalau koneksi yang dipakai ulang (keep-alive)
   ditutup tanpa satu byte balasan, browser berbasis Chromium mengulang request itu, termasuk POST, tanpa memberi tahu
   halaman. Mematikan tombol selama menyimpan tidak menolong.

### Bukti cara kedua

Diuji di lokal 1 Jan 2027, Edge di Windows, database uji. Proxy meneruskan request ke API, lalu menutup koneksi tanpa balasan
untuk kiriman pertama. `fetch` dipanggil satu kali dari halaman:

| Endpoint | Sampai ke API | Yang dilihat halaman | Isi database |
|---|---|---|---|
| `POST /debts` | 2x | 201 | 2 catatan hutang |
| `POST /debts/payment` | 2x | 200 | 2 pembayaran |
| `POST /stock/adjustments` (keluar 1) | 2x | 201 | stok 50 menjadi 48 |
| `POST /purchases` (10 pcs) | 2x | 201 | stok 48 menjadi 68 |
| `POST /purchases` Saldo Awal (10 pcs) | 2x | 201 | stok 68 menjadi 88 |
| `POST /stock/cost-corrections` | 2x | 400 | sekali |
| `POST /transactions` (berkunci) | 2x | 200 | 1 transaksi, stok berkurang sekali |

Halaman melihat **sukses**, jadi pengguna tidak punya tanda apa pun bahwa datanya dobel. Seberapa sering ini terjadi lewat
Cloudflare di produksi belum diukur.

## Usulan

Ikuti pola `idempotencyKey` di `transactions`: kolom unik yang boleh kosong di `debt_transactions`, tabel pembelian, dan
catatan koreksi stok. Kiriman dengan kunci yang sama membalas catatan yang sudah ada. Butuh migrasi, jadi rilis API dulu.

Di web, kunci dibuat saat form dibuka dan dipakai lagi selama isinya sama; isi berubah berarti kunci baru. Sampai tiket
ini selesai, `getErrorMessage` masih menyuruh "coba lagi" di form-form ini saat server tidak terjangkau. Setelah
kuncinya ada, anjuran itu aman.

Hindari celah yang sama seperti tiket 15: kiriman kedua tidak boleh ditolak karena membaca data hasil kiriman pertama.

## Acceptance

- [ ] Dua kiriman dengan kunci yang sama, berurutan maupun bersamaan, menghasilkan satu catatan di kelima baris tabel
      pertama.
- [ ] Bayar lunas yang dikirim ulang dibalas sukses, bukan "melebihi total hutang".
- [ ] Request tanpa kunci tetap diterima (web lama masih jalan selama rilis).
- [ ] Uji "browser mengirim ulang sendiri" di atas diulang: satu catatan per endpoint.

## Comments

- 2026-12-28: dibuat dari review Tutup Buku. Sisi web sudah dicek: tombol ditekan tiga kali hanya mengirim satu.
- 2027-01-01: diperluas ke pembelian, Saldo Awal, catat hutang, dan koreksi stok, dengan bukti kiriman ulang browser.
  Ditemukan saat mengerjakan tiket 01. Status dan prioritas ditetapkan Raditya.
