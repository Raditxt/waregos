# 11 — Web: struk dan detail transaksi dari snapshot

Status: ready-for-agent
Type: feature
Blocked by: 07
Estimasi: 1,5 jam
ADR: 0009 (keputusan 4)

## What

- Struk POS, riwayat dan detail transaksi menampilkan baris kemasan sebagai
  "Obat Nyamuk X · 2 Box (isi 5) @ Rp11.000 = Rp22.000", dari field snapshot transaksi, **bukan** dari kemasan saat ini.
- Baris tanpa kemasan tampil seperti sekarang.

## Acceptance

- [ ] Di lokal: jual 2 Box isi 5, lalu ubah nama dan harga kemasannya (isi terkunci, ADR 0009) → struk/detail transaksi lama tetap
      "2 Box (isi 5) @ Rp11.000".
- [ ] `cd apps/web; npx tsc --noEmit` lulus.

## Comments
