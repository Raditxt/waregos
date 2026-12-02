# 04 — Content-Security-Policy di `apps/web/public/_headers`

Status: ready-for-agent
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

- [ ] `connect-src` memuat `https://api.waregos.com`, URL Railway hilang.
- [ ] Daftar halaman yang dicek (admin dan kasir) dan hasil console dicatat di Comments; tidak ada pelanggaran tersisa.
- [ ] Commit Report-Only dan commit enforce terpisah.
- [ ] Setelah deploy (oleh Raditya): header `Content-Security-Policy` tampil di `https://app.waregos.com` dan POS jalan.
- [ ] `npm run build` lulus.

## Comments
