# 01 — Halaman dan state error di web (404, 403, API mati/503)

Status: ready-for-agent
Type: task
Blocked by: None
Jadwal: bagian 3 (server mati) selesai 2027-01-01; bagian 1 (404) dan 2 (403) Januari 2027, setelah parallel run
Lingkup: MAJOR (alur sistem), wajib sebelum go-live

## What

Saat API mati, kena 403, atau halaman tidak ada, kasir harus tahu apa yang terjadi dan apa yang harus dilakukan,
bukan melihat layar kosong atau toast umum.

Yang sudah ada (cek ulang sebelum mulai): `apps/web/src/app/not-found.tsx`, `error.tsx`, `global-error.tsx`,
dan `getErrorMessage` di `apps/web/src/lib/api.ts` (pesan per status, termasuk 403 dan 503). Interceptor axios hanya
menangani 401.

Yang kurang:

1. **404**: web adalah static export di Cloudflare Pages. Pastikan `next build` menghasilkan `out/404.html` dari
   `not-found.tsx` dan path tak dikenal menampilkannya. Tombol kembali mengarah ke `/pos` untuk kasir dan `/dashboard`
   untuk admin (bukan selalu ke dashboard).
2. **403**: kasir yang membuka halaman admin (mis. `/purchases`) lewat URL langsung harus melihat state "tidak punya
   akses" dengan tombol ke `/pos`, bukan halaman setengah jadi atau loop redirect. Data modal tetap tidak boleh tampil.
3. **API tidak terjangkau / 502 / 503 / 504**: error axios tanpa `response` (jaringan putus, tunnel mati) saat ini
   jatuh ke "Terjadi kesalahan". Tampilkan pesan jelas ("Server tidak bisa dihubungi. Cek internet, lalu coba lagi.")
   dengan tombol coba lagi. Di POS, keranjang **tidak boleh hilang** saat checkout gagal karena API mati; idempotency
   key checkout yang sudah ada tetap dipakai saat coba ulang.

Semua teks dalam Bahasa Indonesia. Tetap client-only (tanpa server component atau route handler).

## Acceptance

- [ ] `npm run build` menghasilkan `apps/web/out/404.html`; path ngawur di build statis lokal menampilkan halaman 404.
- [ ] Kasir yang membuka halaman khusus admin melihat state 403 dengan tombol ke POS; tidak ada data modal di Network.
- [x] Dengan API dimatikan: login, POS dan dashboard menampilkan pesan "server tidak bisa dihubungi" + coba lagi;
      keranjang POS tetap utuh, dan checkout ulang setelah API hidup tidak membuat transaksi ganda.
- [ ] `cd apps/web; npx tsc --noEmit` lulus.

## Comments
- 2026-12-09: dijadwalkan Rab 23 Des, sebelum feature freeze 24 Des (sempat pindah ke 5 Jan karena jadwal VM-12 s.d. VM-14 bergeser). Tukar slot dengan tema + identitas toko (G1-03/04), yang pindah ke 5 Jan. Alasan: MAJOR, dan Ibu mulai memakai aplikasi sendiri 26 Des, jadi saat API mati harus ada pesan yang jelas.
- 2027-01-01: bagian 3 (API tidak terjangkau) selesai di branch `feat/web-server-mati`, belum di-merge. Diuji di lokal
  dengan API dimatikan dan balasan yang diputus setelah tersimpan: satu transaksi, stok berkurang sekali. 404 dan 403
  belum dikerjakan. Lanjutannya: tiket 09 (kunci idempotency lain) dan 15 (API menolak penjualan yang sudah tersimpan).
- 2027-01-01: alur checkout diuji serang. Tidak ada yang menahan merge; empat celah kasus tepi dicatat di tiket 16 dan
  17. Bagian 3 dikirim lewat PR. Belum diuji di tablet/HP dan lewat Cloudflare asli. Tiket ini tetap terbuka untuk 404
  dan 403.
