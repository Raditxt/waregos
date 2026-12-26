# 10 — Web: POS per kemasan + harga berubah

Status: resolved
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

- [x] Di lokal (kasir): jual 1 Box + 2 pcs, total benar, stok −7.
- [x] Admin mengubah harga box saat keranjang kasir terbuka → bayar → baris box ditandai, harga baru tampil,
      keranjang utuh; bayar lagi → berhasil dengan harga baru.
- [x] Produk tanpa kemasan berjalan seperti sebelumnya.
- [x] `cd apps/web; npx tsc --noEmit` lulus.

## Comments

### 2026-12-26 — selesai

Diuji di browser lokal (`localhost:3000`, database `[::1]:5432`), sebagai kasir `ibu` kecuali disebut lain. Logika keranjang
ada di `lib/cart.ts` (fungsi murni), dengan tes `lib/cart.test.ts`.

- 1 Box isi 5 + 2 pcs: dua baris, total Rp16.000. Admin mengubah harga box 11.000 → 11.500 saat keranjang terbuka → bayar → 409,
  baris box ditandai "Harga berubah, sebelumnya Rp 11.000", total Rp16.500, keranjang utuh, hanya satu request terkirim. Bayar
  lagi → 201 dengan kunci idempotensi baru, stok 20 → 13 (−7), kembalian benar.
- Harga pcs berubah (`packageId` null): hanya baris pcs yang ditandai. Uang pas yang jadi kurang membuat tombol bayar nonaktif.
- Stok 20: tombol + berhenti di 3 Box + 5 pcs, dengan pesan "Stok X tidak mencukupi (stok 20 pcs)".
- Pencarian: Box muncul, Dus (`canSell = false`) tidak, Karton isi 24 nonaktif "Stok kurang" pada stok 20. Daftar dibatasi
  tingginya (414 dari 636 px) dan bisa digulir.
- Struk: "TEST Obat Nyamuk X · Box isi 5 ×1". Hutang 1 pcs + 1 Box: 201, total Rp14.250.
- Produk tanpa kemasan: satu baris hasil, 3 pcs terjual, berhenti di batas stok 3.
- Hapus baris box tidak menghapus baris pcs produk yang sama.
- Admin dengan harga box = modal × isi: ikon dan teks peringatan tampil, tombol bayar nonaktif (perilaku lama untuk pcs). Kasir
  tidak menerima modal, jadi tidak melihat peringatan apa pun.
- Batas `MAX_TRANSACTION_ITEMS` dan fingerprint yang tidak bergantung urutan dibuktikan lewat tes, tidak di browser.
- `npx tsc --noEmit` lulus.
- Barcode **kemasan** (tambahan atas permintaan Raditya, 26 Des): `GET /products?search=` hanya mencari di produk, jadi kalau hasilnya
  kosong POS mencoba `GET /products/barcode/:barcode`. Diuji sebagai kasir: barcode Box → hanya baris Box, langsung bisa ditambah;
  barcode Dus yang tidak dijual → baris pcs dan Box; barcode pcs dan nama → seperti sebelumnya; barcode tidak dikenal → kosong.
  Barcode harus persis.
- Dari code review, diperbaiki dan diuji di browser: (1) tambah yang ditolak karena stok kini tetap menyimpan stok terbaru, jadi
  tombol + ikut membatasi; (2) menambah lagi baris yang sama memakai harga terbaru dari pencarian dan menandainya; (3) keranjang
  terkunci selama pembayaran diproses, karena barang yang ditambah saat itu hilang tanpa tercatat (bug lama).
- **Keputusan Raditya (26 Des): tetap diblokir.** Admin tidak bisa membayar kalau harga box ≤ modal × isi, sama seperti pcs.
  Kasir tetap bisa, karena kasir tidak menerima modal dan API tidak memeriksanya.
