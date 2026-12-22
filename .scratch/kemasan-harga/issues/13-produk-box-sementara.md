# 13 — Siapkan produk box sementara sebelum stok awal

Status: wontfix
Type: task
Blocked by: None
Jadwal: sebelum stok awal 27–28 Des (Raditya bersama Ibu)
Estimasi: 1 jam
ADR: 0009 (keputusan 12)

## What

Selama kemasan belum live di produksi, produk yang **benar-benar dijual per box** dijual lewat produk terpisah.
Tidak ada perubahan kode.

1. Isi tabel "Products sold per box" di `docs/adr/0009-packages-on-base-unit.md` bersama Ibu (produk, nama box/dus,
   isi, harga box). Produk yang dibeli per dus tetapi hanya dijual eceran **tidak** masuk daftar.
2. Untuk tiap produk di daftar: buat produk "X (Box isi N)" (satuan box, harga box, barcode box bila ada dan berbeda).
3. Saat stok awal: box tersegel masuk produk Box; eceran masuk produk pcs. Pastikan produk pcs punya modal
   (lewat Saldo Awal atau Koreksi biaya = modal box ÷ N), kalau tidak POS menolak menjual pcs.
4. Beri tahu kasir: buka box untuk eceran = dua koreksi stok `CORRECTION` dengan catatan "buka box":
   −1 di produk Box, +N di produk pcs.

## Acceptance

- [ ] Tabel di ADR 0009 terisi dan di-commit.
- [ ] Produk box sementara ada di produksi sebelum stok awal; setiap produk pcs pasangannya punya modal.
- [ ] Kasir sudah mencoba satu kali alur "buka box" (dicatat di Comments).

## Comments

### 2026-12-22 — dibatalkan

Raditya menolak produk box sementara: kemasan (ADR 0009) dibangun sekarang dan live sebelum 1 Januari 2027.
Tabel "Products sold per box" di ADR 0009 tetap diisi bersama Ibu, dipakai untuk mengisi kemasan di tiket 14.
