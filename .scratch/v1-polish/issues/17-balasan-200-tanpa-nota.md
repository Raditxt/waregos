# 17 — Balasan 200 tanpa nota yang benar harus dianggap "belum pasti"

Status: needs-triage
Type: bug
Blocked by: None
Lingkup: web (`app/pos/page.tsx`, `lib/checkout.ts`)

## Masalah

`handleCheckout` menganggap semua balasan 2xx sebagai penjualan tersimpan, tanpa memeriksa isinya. Kalau isinya bukan
JSON atau tidak punya `data`, kunci dilepas dulu (`setUncertain(false)`), lalu `trx.status` melempar error.

## Langkah kejadian

1. Bayar. Penjualan tersimpan, tapi balasannya putus. Keranjang terkunci "Belum pasti tersimpan".
2. Tekan **Coba lagi**. Balasannya 200 berisi HTML, atau JSON tanpa `data`.
3. Kunci lepas. Tidak ada struk dan tidak ada pesan.
4. Kasir menambah barang, lalu bayar lagi. Isi berubah, jadi kuncinya baru.

Hasil di lokal (1 Jan 2027, build produksi dari `65bb1cc`): dua nota. Di konsol browser:
`TypeError: Cannot read properties of undefined (reading 'status')`. Hal yang sama terjadi kalau balasan rusak itu datang
di bayar pertama. Kalau isi keranjang tidak diubah, kuncinya tetap sama dan penjualannya tetap satu.

## Kemungkinan

Sangat rendah. Balasan rusak ini dibuat oleh proxy uji. Jalur nyata di API atau Cloudflare yang menghasilkannya belum
ditemukan.

## Usulan

Anggap `SAVED` hanya kalau balasannya berisi nota (`id`, `invoiceNumber`, `items`). Selain itu `UNCERTAIN`, di bayar
pertama maupun saat mengulang. Tes dulu di `checkout.test.ts`.

## Acceptance

- [ ] Balasan 200 berisi HTML, badan kosong, atau JSON tanpa nota: keranjang terkunci dan pesannya tampil.
- [ ] Coba lagi setelah itu menampilkan struk yang benar, dan tetap satu transaksi.
- [ ] Balasan 200 dan 201 yang normal tidak berubah.

## Comments

- 2027-01-01: dibuat dari uji serangan alur checkout (tiket 01). Diputuskan Raditya: tidak menahan merge.
