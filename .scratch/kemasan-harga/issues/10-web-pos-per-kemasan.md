# 10 — Web: POS per kemasan + harga berubah

Status: ready-for-agent
Type: feature
Blocked by: 07, 08
Estimasi: 3 jam
ADR: 0009 (keputusan 5, 7)

## What

- Hasil pencarian POS: satu baris per satuan yang bisa dijual: "Obat Nyamuk X · pcs · Rp2.500",
  "Obat Nyamuk X · Box isi 5 · Rp11.000". Tanpa tombol ganti kemasan di keranjang.
- Keranjang dikunci (`productId`, `packageId`); "1 Box + 2 pcs" = dua baris. Batas stok di klien memakai total
  satuan dasar per produk.
- Peringatan margin baris kemasan: harga ≤ modal × isi (tetap hanya ikon/teks, tanpa angka modal untuk kasir).
- Checkout mengirim `packageId` dan `sellPrice` yang tampil. Bila API membalas `PRICE_CHANGED`: keranjang **tidak**
  dikosongkan, harga dimuat ulang, baris yang berubah ditandai, kasir menekan bayar lagi untuk konfirmasi.
- Kunci idempotensi tetap dipakai; ubahan keranjang setelah harga berubah membuat kunci baru (perilaku sekarang).

## Acceptance

- [ ] Di lokal (kasir): jual 1 Box + 2 pcs, total benar, stok −7.
- [ ] Admin mengubah harga box saat keranjang kasir terbuka → bayar → baris box ditandai, harga baru tampil,
      keranjang utuh; bayar lagi → berhasil dengan harga baru.
- [ ] Produk tanpa kemasan berjalan seperti sebelumnya.
- [ ] `cd apps/web; npx tsc --noEmit` lulus.

## Comments
