# 14 — Rilis kemasan dan pindahkan produk box sementara

Status: ready-for-human
Type: task
Blocked by: 03–11 (12 boleh menyusul)
Jadwal: usulan ke PM (lihat `docs/roadmap.md`); bukan selama uji paralel kecuali PM memutuskan lain
Estimasi: 2 jam
ADR: 0009 (keputusan 11, 12)

## What

1. **API dulu**: merge PR API, lalu rilis manual (backup → `prisma migrate deploy` setelah membaca baris `Datasource`
   → ganti `API_IMAGE_TAG` → `pull && up -d`, `deploy/README.md`). Cek POS lama masih bisa menjual.
2. **Web belakangan**: merge PR web (auto-deploy Pages).
3. Untuk tiap produk box sementara: buat kemasan di produk pcs (isi, harga, barcode), pindahkan sisa stok box dengan
   sepasang koreksi `CORRECTION` ("pindah ke kemasan": −sisa di produk Box, +sisa × N di produk pcs), lalu nonaktifkan
   produk Box.
4. Isi kemasan untuk produk lain yang dibeli per dus (bisa dibeli saja).

## Acceptance

- [ ] Backup manual sebelum migrate ada di R2 (nama objek dicatat).
- [ ] Setelah API dirilis dan sebelum web di-merge, satu penjualan dari POS lama berhasil.
- [ ] Setelah web live: satu penjualan box dan satu pembelian per dus di produksi tercatat benar (data asli toko, bukan data uji).
- [ ] Tidak ada produk box sementara yang masih aktif; stoknya 0.

## Comments
