# 16 — Backlog: rincian laporan penjualan per kemasan

Status: needs-triage
Type: feature
Blocked by: 07
Jadwal: setelah freeze, tanpa tanggal
ADR: 0009 (keputusan 9)

## What

Laporan penjualan per produk menghitung jumlah dalam satuan dasar. Admin mungkin ingin melihat berapa box dan berapa
pcs terjual. Datanya sudah ada di snapshot `transaction_items` (`package_name`, `package_quantity`).

## Acceptance

- [ ] Dipastikan dulu dengan Raditya apakah dibutuhkan; bila ya, dipecah jadi `ready-for-agent`.

## Comments
