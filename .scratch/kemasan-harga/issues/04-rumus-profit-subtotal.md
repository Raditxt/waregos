# 04 — Laporan: pendapatan dari subtotal, profit = subtotal − modal × quantity

Status: resolved
Type: task
Blocked by: None (rumus baru juga benar untuk data lama, jadi bisa dikerjakan pertama)
Estimasi: 1,5 jam
ADR: 0009 (keputusan 6)

## What

Di `apps/api/src/modules/reports/reports.service.ts`, profit dihitung `(sellPrice − buyPrice) × quantity`
(baris 174, 225, 261) dan pendapatan per produk `sellPrice × quantity` (baris 259). Untuk baris kemasan,
`sellPrice` adalah harga per kemasan, jadi rumus lama salah.

1. **Test dulu.** Fungsi murni (mis. `lineRevenue`, `lineProfit` di `apps/api/src/shared/`) + `*.test.ts` gaya
   `node:assert` yang membuktikan: untuk baris tanpa kemasan (`subtotal = sellPrice × quantity`) rumus baru = rumus lama,
   termasuk harga desimal; untuk baris kemasan (2 box @ 11.000, isi 5, modal 1.800) profit = 4.000.
2. Ganti keempat tempat itu memakai fungsi tersebut. Cari juga pemakaian lain `sellPrice * quantity` di API
   (closing, dashboard) dan catat di Comments apa yang diganti atau kenapa tidak.
3. Kasir tetap tidak melihat profit per produk (tidak ada perubahan hak akses).

## Acceptance

- [x] `npx tsx apps/api/src/shared/<nama>.test.ts` mencetak "...: semua tes lulus"; tambahkan perintahnya ke bagian
      Verification di `CLAUDE.md`.
- [x] Dengan data lokal yang sama, `/reports/summary`, `/reports/closing` dan laporan per produk memberi angka
      identik sebelum dan sesudah perubahan (dicatat di Comments).
- [x] Typecheck API dan web lulus.

## Comments

### 2026-12-22 — selesai

- Fungsi `lineRevenue` dan `lineProfit` di `apps/api/src/shared/line-totals.ts`, dihitung dalam sen. Tes ditulis dulu:
  `line-totals: semua tes lulus`.
- Diganti: `calculateTotals`, `groupByDate` (profit) dan `aggregateByProduct` (pendapatan dan profit) di `reports.service.ts`.
- Tidak diganti: `sellPrice * quantity` di `transactions.service.ts` (total dan subtotal saat penjualan dibuat). Itu bukan
  laporan, dan aturannya untuk kemasan masuk tiket 07. Closing memakai `calculateTotals`; tidak ada pemakaian lain di API.
- Bukti: Postgres lokal, 700 transaksi dan 2.100 baris dengan harga desimal. 396 angka dari `/reports/summary`, `/reports/closing`
  (14 hari), `/reports/monthly` dan `/reports/top-products` sama sebelum dan sesudah (selisih terbesar 6e-11, sisa float).
- Baris kemasan 2 box @ 11.000 isi 5, modal 1.800: closing dan laporan per produk memberi profit 4.000.
- Kasir tetap mendapat 403 di `/reports/top-products`. Typecheck API dan web lulus.
