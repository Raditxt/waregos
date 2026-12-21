# 12 — Web: teks bantu stok dalam kemasan (boleh mundur setelah freeze)

Status: ready-for-agent
Type: feature
Blocked by: 08
Estimasi: 1 jam
Prioritas: **boleh mundur setelah freeze**; kerjakan paling akhir.
ADR: 0009 (keputusan 1, 9)

## What

- Daftar produk, form pembelian, peringatan stok menipis (dan POS, bukan data modal): angka stok tetap satuan dasar,
  ditambah teks turunan untuk kemasan aktif **terbesar**: "127 pcs (3 Dus + 7)". Tidak disimpan.
- Form koreksi stok: input tetap satuan dasar, dengan teks bantu di bawahnya "= 3 Dus isi 40 + 7 pcs".

## Acceptance

- [ ] Produk stok 127 dengan Dus isi 40 → "127 pcs (3 Dus + 7)"; tanpa kemasan → hanya "127 pcs".
- [ ] Tidak ada input per kemasan di koreksi stok.
- [ ] `cd apps/web; npx tsc --noEmit` lulus.

## Comments
