# 14 — Daftar produk di form pembelian terlalu sempit di HP mendatar

Status: needs-triage
Type: bug
Gate: setelah v1.0.0
Lingkup: web (`apps/web/src/app/purchases/page.tsx`)

Di HP mendatar (844x390), area daftar produk di form **Catat Pembelian** hanya setinggi sekitar 24px, jadi baris produk
hampir tidak bisa dibaca atau diisi. Header, isian supplier dan pencarian, serta footer tidak ikut bergulir (`shrink-0`),
sedangkan tinggi dialog dibatasi `max-h-[90vh]`. Hanya sisa tingginya yang dipakai daftar produk.

Tata letak ini sudah ada sebelum pembelian per kemasan (`.scratch/kemasan-harga/` 09).

Sementara: pakai HP tegak, tablet, atau laptop.

## Acceptance

- [ ] Di 844x390, dengan dua baris produk, semua isian, pratinjau modal, total, dan tombol Simpan bisa dijangkau dan dibaca.
- [ ] Hasil pencarian produk bisa dipilih di 844x390.
- [ ] Mode **Saldo Awal** dicek di ukuran yang sama (belum diukur).
- [ ] Tampilan di 390x844, 768x1024, 1024x768, dan 1280x900 tidak berubah.

## Comments

- 2026-12-29: ditemukan saat cek manual web 09. Di 390x844 area ini 268px, di 1024x768 362px.
