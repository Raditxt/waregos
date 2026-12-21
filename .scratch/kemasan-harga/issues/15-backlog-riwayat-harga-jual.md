# 15 — Backlog: riwayat harga jual (kind COST/SELL)

Status: needs-triage
Type: feature
Blocked by: None
Jadwal: setelah freeze, tanpa tanggal
ADR: 0009 (keputusan 10)

## What

`price_history` hanya berisi koreksi modal. Perubahan harga jual (produk dasar dan kemasan) sejak ADR 0009 hanya ada
di audit log. Usulan dari grilling D16: kolom `kind` (`COST`/`SELL`) dengan backfill `COST`, `package_id` nullable,
UI riwayat dengan label "Modal" dan "Harga jual · Box", endpoint tetap `adminOnly`. Perlu grilling singkat dulu
(apakah riwayat lama diisi dari audit log).

## Acceptance

- [ ] Grilling dicatat di Comments; tiket dipecah jadi `ready-for-agent`.

## Comments
