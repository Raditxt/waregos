# 08 — Web: kelola kemasan di halaman Produk (admin)

Status: ready-for-agent
Type: feature
Blocked by: 05
Estimasi: 2,5 jam
ADR: 0009 (keputusan 2, 3)

## What

- Di dialog/detail produk (admin): daftar kemasan aktif dan form tambah/ubah/nonaktifkan: nama, isi (dalam satuan dasar
  produk, labelnya menyebut satuannya: "Isi (pcs)"), centang "Bisa dibeli" dan "Bisa dijual", harga jual (wajib bila
  bisa dijual), barcode opsional.
- Peringatan margin bila harga kemasan ≤ modal × isi (admin melihat modal; kasir tidak membuka halaman ini).
- Error barcode bentrok dari API ditampilkan apa adanya.
- Semua request lewat `lib/api.ts`; teks UI Bahasa Indonesia.

## Acceptance

- [ ] Di lokal: tambah Box isi 5 Rp11.000 ke satu produk, ubah harganya, nonaktifkan; ketiganya tampil benar dan
      muncul di audit log.
- [ ] Form menolak isi < 2, kedua centang kosong, dan bisa dijual tanpa harga, sebelum request dikirim.
- [ ] Login kasir: tidak ada tombol kelola kemasan.
- [ ] `cd apps/web; npx tsc --noEmit` lulus.

## Comments
