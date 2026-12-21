# 04 — Laporan: pendapatan dari subtotal, profit = subtotal − modal × quantity

Status: ready-for-agent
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

- [ ] `npx tsx apps/api/src/shared/<nama>.test.ts` mencetak "...: semua tes lulus"; tambahkan perintahnya ke bagian
      Verification di `CLAUDE.md`.
- [ ] Dengan data lokal yang sama, `/reports/summary`, `/reports/closing` dan laporan per produk memberi angka
      identik sebelum dan sesudah perubahan (dicatat di Comments).
- [ ] Typecheck API dan web lulus.

## Comments
