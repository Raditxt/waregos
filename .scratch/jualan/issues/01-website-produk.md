# 01 — Website produk di waregos.com

Status: needs-triage
Type: feature
Blocked by: None (bagian studi kasus menunggu paralel run lulus, ±12 Jan 2027)
Jadwal: 2026-12-24 (hari feature freeze)

## What

Website untuk menjual Waregos sebagai layanan, di root `waregos.com` dan `www.` (ADR 0005). Gaya mengikuti situs
produk POS sejenis: fitur, alur kerja, tautan demo, kontak. Bagian **studi kasus** (Toko Rabay Orange) baru diisi
setelah paralel run lulus.

Belum siap dikerjakan. Perlu `/grilling` untuk menentukan:

- Target pembeli dan pesan utama (toko kelontong satu cabang? minimarket?).
- Daftar fitur yang ditonjolkan; hanya yang benar ada di v1 (tanpa QRIS, tanpa yang belum dibangun).
- Alur yang ditampilkan (restock → jual → tutup kasir → laporan), dengan screenshot dari demo (tiket 02), bukan dari
  data toko.
- Kontak: saluran apa (form, WhatsApp, email) tanpa menaruh data pribadi di repo publik.
- Tempat kode dan hosting: folder baru di monorepo vs repo terpisah; Cloudflare Pages statis.
- Harga: ditampilkan atau "hubungi kami".

## Acceptance

- [ ] Hasil `/grilling` dicatat di Comments, lalu tiket dipecah jadi tiket `ready-for-agent`.

## Comments
