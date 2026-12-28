# 11 — Laporan, Audit Log, dan Dashboard masih memakai tanggal perangkat

Status: needs-triage
Type: bug
Lingkup: web

`reports/page.tsx`, `audit/page.tsx`, dan `dashboard/page.tsx` menghitung "hari ini" dengan `format(new Date(), ...)`, jadi
mengikuti zona waktu perangkat. Di perangkat WIB antara 23.00 dan 24.00, "hari ini" masih kemarin menurut toko. Jam di
Audit Log juga jam perangkat. Closing dan Daftar Nota sudah memakai `shopDateString` (WITA).

Usulan: pakai `shopDateString`, `formatShopDate`, dan `formatShopTime`.

## Comments

- 2026-12-28: dibuat dari review Tutup Buku. `max` yang mentok di tanggal build sudah diperbaiki terpisah.
