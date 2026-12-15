# 14 — Cutover

Status: resolved
Type: task
Blocked by: 12, 13, 10 (disk check live), `.scratch/api-hardening/` 01 and 02
Stage: 6
Schedule: 2026-12-11 (moves later if 13 slips; 13 is never cut)
ADR: 0005, 0006
Host: Nevacloud Nevalite 1GB (1 vCPU, 1 GB RAM + 2 GB swap, 20 GB NVMe), Waregos only. ADR 0005 revision 2026-12-02.

## Steps

As in `docs/roadmap.md` stage 6:

1. Attach `app.waregos.com` to Cloudflare Pages.
2. Set `NEXT_PUBLIC_API_URL=https://api.waregos.com/api` for the Pages build; set `CORS_ORIGINS=https://app.waregos.com,https://waregos.pages.dev` on the API.
3. Re-enable production auto-deploy, retry deployment `38117c5` (or the current `main`), smoke test both origins.
4. Move/confirm UptimeRobot for the web.

## Acceptance

- [x] ADR 0008 verification repeated right before cutover: no `ports:` on `api`/`db` in `docker compose config`, nothing on 3001/5432 in `ss -tlnp`, only Waregos containers on the internal network.
- [x] Admin and cashier flows work from `app.waregos.com`; cashier sees no cost data.
- [x] Roadmap and `CLAUDE.md` "Current state" updated.

## Comments
- 2026-12-02: dijadwalkan 11 Des di host Nevalite 1GB. Gerbang: restore drill dari R2 produksi (tiket 13).
- 2026-12-09: cutover digeser ke Min 13 Des, mengikuti pergeseran 2 slot VM-12 dan VM-13. Gerbang tetap restore drill dari R2 produksi (tiket 13).
- 2026-12-15: cutover selesai. Sesi `cutover` 11:23–11:48Z (18:23–18:48 WIB), 23/23 cek lulus.
  - Server tetap di image `712a981` (API dan backup). `CORS_ORIGINS` sudah
    `https://app.waregos.com,https://waregos.pages.dev` sejak VM-12, jadi API tidak dibuat ulang. Preflight: kedua
    origin diizinkan, origin asing ditolak.
  - ADR 0008 dicek ulang tepat sebelum cutover: `docker compose config` tanpa `ports`, tidak ada port container ke
    host, listener publik hanya SSH 22, 3001/5432 tidak terdengar, network internal hanya `db`, `api`, `cloudflared`.
  - Titik mundur: backup manual `waregos-20261215-112341Z.dump.age` (43.907 byte) di R2 produksi sebelum web
    dipindah. Tidak ada dump baru dari Supabase: data beku sejak 13 Nov dan freeze dump sudah di VPS. Web lama tidak
    bisa jadi titik mundur karena Railway sudah mati.
  - Cloudflare Pages: env Production `NEXT_PUBLIC_API_URL=https://api.waregos.com/api` (Preview sengaja kosong),
    custom domain `app.waregos.com` aktif (sertifikat sampai 13 Feb 2027), automatic production deployments untuk
    `main` **dinyalakan**. Deploy production dari `main` `2210cf6` lewat deploy hook sementara (dihapus setelah
    dipakai; Retry deployment akan membangun ulang commit lama). Bundle di `app.waregos.com` dan `waregos.pages.dev`
    memuat `https://api.waregos.com/api` dan tidak memuat `railway.app`. `/login/` 200 dengan header keamanan.
  - Smoke test di `app.waregos.com`: login admin, dashboard, produk, laporan; akun kasir dibuat; produk
    `TEST Cutover` (jual 1000), pembelian `PRC-20261215-8964C0D4` (1 × 800), transaksi CASH `TRX-20261215-81D00E51`
    (Rp1.000) pukul 18:41 WIB, stok 0 → 1 → 0, lalu produk dinonaktifkan (ikon hapus = soft delete,
    `is_active=false`; UI tidak punya toggle aktif). Kasir tidak melihat harga beli, modal, atau laba per produk;
    laba harian di dashboard tetap terlihat (keputusan terbuka di `CLAUDE.md`). Login admin lewat
    `waregos.pages.dev` jalan. Audit log: LOGIN admin dan kasir tercatat dengan IP publik. Console tanpa error merah
    selain peringatan CSP Report-Only (`connect-src` masih Railway, dibereskan di `.scratch/v1-polish/` 04).
  - UptimeRobot: monitor baru untuk `https://app.waregos.com/login/` (5 menit), Up. Monitor API tetap.
  - Memori setelah cutover: host 488/961 MiB, `api` 85/256, `db` 45/384, `cloudflared` 24/64, swap 7 MiB, disk 35%.
  - Catatan: simpan pembelian pertama sekitar 6 detik (bandingkan dengan pengukuran G1-01).
  - **Keputusan Raditya:** data uji tidak dibiarkan. Dihapus lewat SQL manual sebelum stok awal 27–28 Des, tiket 16.
    Pengecualian tercatat dari aturan pembelian immutable, karena barisnya data uji, bukan transaksi toko.
  - Sesi `cek` 21:54Z (16 Des 04:54 WIB), 2/2 lulus: run terjadwal pertama setelah transaksi uji (slot 00:00 WIB
    16 Des) OK pukul 00:20 WIB, objek `waregos-20261215-172056Z.dump.age` (45.435 byte, naik dari 43.907 karena data
    uji) ada di R2 produksi. Memori: host 516/961 MiB, `api` 105/256, swap 11 MiB, disk 35%.
  - Roadmap, `docs/history.md`, `docs/architecture.md`, README, dan `CLAUDE.md` "Current state" diperbarui.
