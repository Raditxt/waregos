# 02 — Demo di Render + Neon

Status: ready-for-human
Type: task
Blocked by: `.scratch/vps-migration/issues/14-cutover.md`
Jadwal: 2026-12-25
ADR: 0005 (revisi 2026-12-02)

## What

Sistem demo di `demo.waregos.com` untuk calon pembeli. **Terpisah total dari toko**: database, secret, tunnel dan
akun tidak ada yang sama dengan produksi. Cold start boleh (free tier).

1. **Database**: Neon free, project baru khusus demo. `prisma migrate deploy` + seed **data dummy** (produk, kategori,
   transaksi contoh, akun admin dan kasir demo). Data toko tidak pernah disalin ke sini.
2. **API**: Render free, web service dari image publik GHCR `waregos-api` (tag SHA dari `main`, sama seperti produksi;
   tidak build ulang). Env sendiri: `DATABASE_URL`/`DIRECT_URL` ke Neon, `JWT_SECRET` baru, `CORS_ORIGINS` =
   origin web demo, `TRUST_PROXY_CIDRS` sesuai proxy Render (wajib di production, ADR 0008).
3. **Web**: project Cloudflare Pages terpisah, `NEXT_PUBLIC_API_URL` ke API demo, custom domain `demo.waregos.com`.
4. Kredensial demo boleh ditampilkan di halaman login demo / website produk; kredensial produksi tidak.

Yang perlu dicek saat mengerjakan (catat di Comments):

- Seed sekarang membuat user contoh hanya di dev, dan `SEED_ADMIN_*` hanya dengan `NODE_ENV=production`. Demo butuh
  seed dummy yang lengkap (produk, stok awal, transaksi); kemungkinan perlu skrip seed demo terpisah (tiket kode baru).
- Rentang IP proxy Render untuk `TRUST_PROXY_CIDRS`; kalau tidak ada daftar resmi, putuskan dan catat risikonya
  (rate limit login di demo).
- Reset data demo berkala (opsional): cara termurah tanpa menyentuh produksi.

## Acceptance

- [ ] `https://demo.waregos.com` bisa login dengan akun demo, POS dan laporan jalan dengan data dummy.
- [ ] Tidak ada secret, database atau host yang dipakai bersama produksi (dicek dan dicatat di Comments).
- [ ] Langkah setup tercatat di Comments tanpa token, password atau URL koneksi.

## Comments
