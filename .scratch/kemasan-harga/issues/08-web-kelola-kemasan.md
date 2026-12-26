# 08 — Web: kelola kemasan di halaman Produk (admin)

Status: resolved
Type: feature
Blocked by: 05
Estimasi: 2,5 jam
ADR: 0009 (keputusan 2, 3)

## What

- Di dialog/detail produk (admin): daftar kemasan aktif dan form tambah/ubah/nonaktifkan: nama, isi (dalam satuan dasar
  produk, labelnya menyebut satuannya: "Isi (pcs)"), centang "Bisa dibeli" dan "Bisa dijual", harga jual (wajib bila
  bisa dijual), barcode opsional.
- **Isi hanya diisi saat tambah.** Saat ubah, isi tampil terkunci dengan teks bantu "Isi tidak bisa diubah. Hapus kemasan ini,
  lalu buat yang baru." API menolak isi yang berbeda (400), tetapi menerima nilai yang sama (ADR 0009 keputusan 2).
- Peringatan margin bila harga kemasan ≤ modal × isi (admin melihat modal; kasir tidak membuka halaman ini).
- Error barcode bentrok dari API ditampilkan apa adanya.
- Semua request lewat `lib/api.ts`; teks UI Bahasa Indonesia.

## Acceptance

- [x] Di lokal: tambah Box isi 5 Rp11.000 ke satu produk, ubah harganya, nonaktifkan; ketiganya tampil benar dan
      muncul di audit log.
- [x] Form menolak isi < 2, kedua centang kosong, dan bisa dijual tanpa harga, sebelum request dikirim.
- [x] Saat ubah, isi tampil tetapi tidak bisa diketik; menyimpan harga baru berhasil.
- [x] Login kasir: tidak ada tombol kelola kemasan.
- [x] `cd apps/web; npx tsc --noEmit` lulus.

## Comments

### 2026-12-26 — selesai

Diuji di browser lokal (`localhost:3000`, database `[::1]:5432`) sebagai admin uji dan kasir `ibu`.

- UI ada di `products/package-manager.tsx`, dibuka dari bagian KEMASAN di dialog edit produk. Aturan form ada di `lib/packages.ts`,
  dengan tes `lib/packages.test.ts`.
- Box isi 5 ditambahkan dengan harga Rp9.000 (= modal 1.800 × 5): peringatan tampil dan simpan tetap berhasil. Harga lalu diubah ke
  Rp11.000, dan kemasan dihapus setelah konfirmasi. Daftar benar di setiap langkah; audit log berisi `CREATE_PACKAGE`,
  `UPDATE_PACKAGE`, `DELETE_PACKAGE` dengan badge hijau, biru, merah.
- Isi 1, isi 2.5, dua centang kosong, dan bisa dijual tanpa harga ditolak dengan pesan; tidak ada request yang terkirim.
- Saat ubah, kolom isi terkunci dengan teks bantu; harga baru tersimpan.
- Barcode dikosongkan → body berisi `"barcode":null`. "Bisa dijual" dimatikan → `"sellPrice":null`.
- Barcode milik produk lain → "Barcode sudah dipakai TEST Obat Nyamuk X", isian form tetap ada.
- Setelah tambah/ubah/hapus: `GET /products/:id` lalu daftar di halaman yang sama (diuji di halaman 2 dari 2). Nama produk yang
  sedang diketik tidak hilang.
- Kasir: halaman Produk tidak punya tombol edit atau kelola kemasan.
- Modal null tanpa peringatan dibuktikan lewat tes, tidak di browser.
- `npx tsc --noEmit` lulus.
