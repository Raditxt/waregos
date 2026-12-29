# 09 — Web: form pembelian dan Saldo Awal per kemasan

Status: resolved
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

- [x] Di lokal: pembelian 2 dus isi 24 @ 50.000 → pratinjau modal = `products.buy_price` setelah simpan = output test
      tiket 06; total 100.000.
- [x] Kemasan yang hanya bisa dijual tidak muncul di pilihan.
- [x] Pembelian per satuan dasar berjalan seperti sebelumnya.
- [x] `cd apps/web; npx tsc --noEmit` lulus.

## Comments

2026-12-29: kode selesai di branch `feat/web-pembelian-kemasan` (`apps/web/src/lib/purchase-lines.ts` + tes).
Tersisa: cek manual di localhost untuk tiga butir Acceptance pertama, lalu merge oleh Raditya.

2026-12-29: **selesai**, di-merge (PR #79, `fe865c1`) dan web produksi ter-deploy 15:50 WITA. API tidak berubah.
Dicek lewat UI di localhost, pratinjau dibandingkan dengan database:

- Stok 0, 2 Dus isi 24 @ 50.000: 48 pcs, total 100.000, `buy_price` 2083.33 (sama dengan pratinjau dan tes tiket 06).
- Stok 48, 1 Dus @ 50.000 + 5 pcs @ 2.500: stok 77, total 62.500, `buy_price` 2110.39.
- Kemasan yang hanya bisa dijual tidak muncul di pilihan Satuan.
- Produk tanpa kemasan: tidak ada pilihan Satuan, form dan riwayat seperti sebelumnya.
- Saldo Awal 3 Dus @ 50.000: stok 72, `buy_price` 2083.33. Dialog konfirmasi ditolak: tidak ada yang tersimpan dan isi form
  tetap. Diterima: tersimpan sekali.
- Tampilan 390x844, 768x1024, dan 1024x768 tidak terpotong. HP mendatar (844x390) terlalu sempit, sudah begitu sebelum
  tiket ini: `.scratch/v1-polish/` 14.

Pembelian per dus pertama di produksi belum dicoba; itu bagian tiket 14.
