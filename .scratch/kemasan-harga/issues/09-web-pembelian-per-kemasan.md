# 09 — Web: form pembelian dan Saldo Awal per kemasan

Status: ready-for-human
Type: feature
Blocked by: 06, 08
Estimasi: 2,5 jam
ADR: 0009 (keputusan 8)

## What

- Di baris pembelian (`apps/web/src/app/purchases/page.tsx`): pilih satuan = satuan dasar atau kemasan aktif dengan
  "Bisa dibeli". Jumlah dan harga diketik per satuan yang dipilih (harga sesuai nota: "Rp50.000 / Dus").
  Tampil "= 48 pcs".
- Pratinjau modal (baris 104–109) memakai `movingAverageCost` dari `@waregos/utils`, bukan rumus sendiri.
- Total pembelian = jumlah `subtotal` baris (cocok dengan nota).
- Mode Saldo Awal memakai pilihan yang sama.
- Detail pembelian dan riwayat pembelian produk menampilkan "2 Dus isi 24 @ Rp50.000".

## Acceptance

- [ ] Di lokal: pembelian 2 dus isi 24 @ 50.000 → pratinjau modal = `products.buy_price` setelah simpan = output test
      tiket 06; total 100.000.
- [ ] Kemasan yang hanya bisa dijual tidak muncul di pilihan.
- [ ] Pembelian per satuan dasar berjalan seperti sebelumnya.
- [x] `cd apps/web; npx tsc --noEmit` lulus.

## Comments

2026-12-29: kode selesai di branch `feat/web-pembelian-kemasan` (`apps/web/src/lib/purchase-lines.ts` + tes).
Tersisa: cek manual di localhost untuk tiga butir Acceptance pertama, lalu merge oleh Raditya.
