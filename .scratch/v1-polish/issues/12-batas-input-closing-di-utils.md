# 12 — Batas isian Tutup Buku ditulis dua kali

Status: needs-triage
Type: refactor
Lingkup: `packages/utils`, API, web

Batas catatan (500 karakter) dan kas aktual (Rp1.000.000.000) ada di `reports.schema.ts` dan `closing-cash.ts`. Pindahkan
ke bagian "BATAS INPUT" di `packages/utils/src/index.ts`, seperti `MAX_TRANSACTION_ITEMS`. Pengubah ke sen di
`closing-cash.ts` juga bisa memakai `toSen` dari `lib/packages.ts`.

## Comments

- 2026-12-28: dibuat dari review Tutup Buku. Perilaku sekarang sudah sama, jadi tidak mendesak.
