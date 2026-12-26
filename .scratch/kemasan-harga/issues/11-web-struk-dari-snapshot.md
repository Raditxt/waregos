# 11 — Web: struk dan detail transaksi dari snapshot

Status: resolved
Type: feature
Blocked by: 07
Estimasi: 1,5 jam
ADR: 0009 (keputusan 4)

## What

- Struk POS, riwayat dan detail transaksi menampilkan baris kemasan sebagai
  "Obat Nyamuk X · 2 Box (isi 5) @ Rp11.000 = Rp22.000", dari field snapshot transaksi, **bukan** dari kemasan saat ini.
- Baris tanpa kemasan tampil seperti sekarang.

## Acceptance

- [x] Di lokal: jual 2 Box isi 5, lalu ubah nama dan harga kemasannya (isi terkunci, ADR 0009) → struk/detail transaksi lama tetap
      "2 Box (isi 5) @ Rp11.000".
- [x] `cd apps/web; npx tsc --noEmit` lulus.

## Comments

### 2026-12-26 — selesai

- **Cakupan:** satu-satunya layar transaksi di web yang menampilkan barang adalah struk POS. Halaman riwayat dan detail
  transaksi belum ada di web dan tidak dibuat di tiket ini.
- Riwayat di halaman Hutang juga menampilkan barang ("X · Box isi 5 ×2 = Rp 22.000"), dari JSON yang disimpan saat menjual,
  jadi sudah berupa snapshot. Formatnya tidak diubah di tiket ini.
- Struk kini memakai `items` dari balasan `POST /transactions`, bukan keranjang. Format barisnya fungsi murni di
  `lib/receipt.ts`, dengan tes `lib/receipt.test.ts` (pcs, kemasan, dan kemasan yang nama serta harganya sudah diganti).
- Diuji di browser lokal (`localhost:3000`, database `localhost:5432`) sebagai kasir `ibu`: 2 Box isi 5 + 1 pcs, bayar
  Rp30.000. Struk menampilkan "TEST Struk Obat Nyamuk X · 2 Box (isi 5) @ Rp 11.000" "= Rp 22.000" dan
  "TEST Struk Obat Nyamuk X ×1" "Rp 2.500"; total Rp24.500, kembalian Rp5.500, stok 40 → 29 (−11).
- Kemasan lalu diganti menjadi "Pak" Rp12.500 langsung di database lokal. `GET /transactions/:id` untuk transaksi tadi, lewat
  fungsi yang sama, tetap "2 Box (isi 5) @ Rp 11.000". Ini tidak diuji di browser, karena web tidak punya layar transaksi lama.
- Rupiah ditulis "Rp 11.000" (dengan spasi) karena memakai `formatRupiah`, sama seperti baris lain di struk.
- `productName` bukan snapshot: API mengambil nama produk saat ini. Tidak berpengaruh pada struk yang baru dibayar, tetapi
  perlu diingat kalau nanti ada halaman riwayat.
- `npx tsc --noEmit` lulus.
