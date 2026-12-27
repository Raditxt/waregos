# 04 — Content-Security-Policy di `apps/web/public/_headers`

Status: resolved
Type: task
Blocked by: `.scratch/vps-migration/issues/14-cutover.md` (API sudah di `https://api.waregos.com`)
Jadwal: 2026-12-15
Lingkup: MAJOR (keamanan), wajib sebelum go-live

## What

`apps/web/public/_headers` sudah punya `Content-Security-Policy-Report-Only`, tapi `connect-src` masih menunjuk
API Railway lama dan header-nya belum ditegakkan.

1. **Report-Only dulu.** Ganti `connect-src` jadi `'self' https://api.waregos.com` (wajib memuat
   `https://api.waregos.com`; URL Railway dihapus). Direktif lain tetap kecuali ada pelanggaran nyata.
2. **Cek console.** Build lokal (`npm run build`, sajikan `apps/web/out`), buka login, POS (checkout tunai dan
   hutang), produk, pembelian, laporan, penutupan dan pengguna, sebagai admin dan kasir. Catat setiap pelanggaran
   CSP di console; perbaiki direktif hanya untuk sumber yang memang dipakai.
3. **Baru enforce.** Kalau console bersih, ganti nama header menjadi `Content-Security-Policy` (tanpa
   `-Report-Only`) di commit terpisah, supaya rollback cukup revert satu commit.

Catatan: `'unsafe-inline'` di `script-src` dibutuhkan skrip inline static export Next; jangan dihapus di tiket ini
(nonce/hash butuh server, tidak ada di static export). `Permissions-Policy: camera=()` akan memblokir scan kamera
(G1-02); biarkan dulu, diubah di tiket itu.

Origin lokal (`http://localhost:3001`) tidak dimasukkan ke header produksi. Untuk uji lokal, cukup baca laporan
Report-Only atau pakai override sementara yang tidak di-commit.

## Acceptance

- [x] `connect-src` memuat `https://api.waregos.com`, URL Railway hilang.
- [x] Daftar halaman yang dicek (admin dan kasir) dan hasil console dicatat di Comments; tidak ada pelanggaran tersisa.
- [x] Commit Report-Only dan commit enforce terpisah.
- [x] Setelah deploy (oleh Raditya): header `Content-Security-Policy` tampil di `https://app.waregos.com` dan POS jalan.
- [x] `npm run build` lulus.

## Comments

**2026-12-26, uji lokal (branch `feat/csp-enforce`)**

Build statis disajikan dengan header enforce, API dan database sekali pakai di Docker. Origin API di header
ditukar ke API lokal, dan pelanggaran dicatat lewat `report-uri` (keduanya hanya di server uji, tidak di-commit).

- Admin: login, dashboard, POS (checkout tunai dan hutang), produk, pembelian, closing, hutang, laporan, users, audit, 404.
- Kasir: login, dashboard, POS, produk, closing, hutang.
- Hasil: tidak ada pelanggaran dari aplikasi. Request terlarang yang sengaja dikirim terblokir dan tercatat.
- Tidak diuji: menyimpan pembelian, tombol Tutup Buku, checkout sebagai kasir.

**Masih terbuka:** di produksi, Cloudflare Web Analytics menyuntik `https://static.cloudflareinsights.com/beacon.min.js`,
yang melanggar `script-src`. Matikan Web Analytics untuk `app.waregos.com` di dashboard Cloudflare (Raditya) sebelum
merge. Aplikasi tetap jalan kalau skrip itu diblokir, tapi console tidak bersih.

**2026-12-26, produksi (PR #64, `main` di `ff2114f`)**

- Raditya mematikan Cloudflare Web Analytics sebelum merge. Skrip beacon hilang dari halaman login.
- Deploy Cloudflare Pages selesai 20.58 WITA. Header enforce tampil di 11 halaman dan halaman 404, tanpa
  `-Report-Only`, dengan `connect-src` ke `https://api.waregos.com`.
- Panggilan ke API dari halaman login produksi tembus.
- Raditya login di produksi dan menyatakan aman. Screenshot console mencakup login dan dashboard: tidak ada
  pelanggaran atau error.

**2026-12-27, uji lokal susulan (`main` di `a46ed75`)**

Cara uji sama seperti 26 Des: build statis dengan header enforce, API dan database sekali pakai di Docker, origin API
ditukar ke lokal dan `report-uri` ditambahkan hanya di server uji.

- Admin: simpan pembelian (10 pcs, kedaluwarsa, harga jual baru) berhasil.
- Kasir: checkout tunai dan hutang berhasil, struk tampil. Stok dan transaksi di database cocok.
- Hasil: tidak ada pelanggaran dari aplikasi. Request terlarang yang sengaja dikirim terblokir dan tercatat.
- Console menampilkan 404 untuk file prefetch Next (`__next.<halaman>.__PAGE__.txt`), bukan pelanggaran CSP. Build di
  Windows menaruh file itu di dalam folder. Belum dicek di produksi.
- Masih belum diuji: tombol Tutup Buku, checkout dengan kemasan, dan scan barcode.
