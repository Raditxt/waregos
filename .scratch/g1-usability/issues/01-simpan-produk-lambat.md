# 01 — Simpan produk baru terasa lambat (3–5 detik)

Status: resolved
Type: bug
Blocked by: None (bisa mulai sekarang)
Sumber: uji POS dengan Ibu, 2026-11-15 (laptop, data dummy, akses via HP)

## What

Saat uji G1, menyimpan produk baru butuh 3–5 detik sampai dialog tertutup. Uji itu jalan di
mode dev (`next dev` + `tsx watch`), jadi lambatnya bisa saja karena kompilasi on-demand,
bukan karena API atau database.

Ukur dulu di build produksi lokal sebelum mendiagnosis apa pun:

1. API lokal (`npm run build`, lalu jalankan `apps/api/dist`), database localhost.
2. Web: `next build` lalu sajikan hasil static export (`apps/web/out`) atau `next start`.
3. Buka DevTools → Network, simpan produk baru beberapa kali (minimal 5), catat waktu
   `POST /api/products` dan waktu total sampai dialog tertutup.

## Acceptance

- [x] Waktu `POST /api/products` (minimal 5 kali) tercatat di Comments, beserta cara build dan
      perangkat yang dipakai.
- [x] Kalau semua < 1 detik: tutup sebagai artefak mode dev (`Status: resolved`, alasan di Comments).
- [ ] Kalau tidak: jalankan `/diagnosing-bugs` dan catat temuannya di Comments.

## Comments
- 2026-12-09: diukur di build produksi Sen 14 Des (sekitar 30 menit, di awal sesi sebelum grilling G1-05). Di bawah 1 detik: tiket ditutup dan slot 11 Jan kosong. 1 detik atau lebih: fix tukar slot dengan laporan write-off (G1-01 ke 22 Des, write-off ke 11 Jan), sudah disetujui PM.
- 2026-12-21: diukur. Semua di bawah 1 detik, tiket ditutup sebagai artefak mode dev.
  - Build produksi lokal (API `tsup` → `node dist/index.js`, `NODE_ENV=production`, Postgres 16
    localhost, main 9fa1301), curl 5 kali: `POST /api/products` 10–18 ms, `POST /api/purchases`
    (1 item) 17–33 ms.
  - Produksi (`app.waregos.com` → `api.waregos.com`, laptop + browser desktop, admin), 5 produk asli,
    waktu diukur di browser dengan pembungkus XHR di Console: 356, 228, 290, 197, 477 ms
    (#1 setelah halaman diam beberapa menit). Dialog tertutup tepat setelah satu POST selesai.
  - Simpan pembelian pertama ±6 detik saat cutover 15 Des belum terulang; pembelian asli belum ada
    untuk diukur. Cek ulang sekilas saat input saldo awal 27–28 Des; kalau lambat lagi, buka tiket baru.
