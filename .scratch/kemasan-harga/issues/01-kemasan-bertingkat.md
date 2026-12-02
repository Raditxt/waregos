# 01 — Kemasan bertingkat (dus / box / pcs)

Status: needs-triage
Type: feature
Blocked by: None
Jadwal: grilling 2026-12-17 → ADR, bangun 18–19 Des
Lingkup: masuk v1 sebelum feature freeze 24 Des. Kalau molor, tiket 02 (harga bertingkat) yang pindah ke Januari;
freeze tetap 24 Des.

## What

Toko membeli dan kadang menjual dalam dus atau box, tapi stok dihitung per pcs.

Yang sudah diputuskan:

- **Stok dasar selalu pcs.** Dus dan box hanya kemasan dengan isi (mis. 1 box = 10 pcs, 1 dus = 4 box).
- **Harga pcs boleh ≠ harga box ÷ isi.** Harga jual tiap kemasan disimpan sendiri.
- **Barcode box bisa sama atau beda** dengan barcode pcs.

Belum siap dikerjakan. Perlu `/grilling`, hasilnya jadi ADR baru, lalu tiket vertikal `ready-for-agent`:

- Model data: tabel kemasan per produk (nama, isi dalam pcs, harga jual, barcode opsional) atau kolom di produk?
  Berapa tingkat maksimal?
- Barcode sama untuk box dan pcs: saat scan, POS memilih yang mana (default pcs + ganti kemasan, atau tanya)?
- Restock dalam dus/box: modal rata-rata bergerak (ADR 0001) tetap per pcs; bagaimana harga beli per dus dikonversi?
  Data restock tetap immutable.
- Stok opname dan penyesuaian: tetap pcs saja, atau boleh input dus/box?
- Struk, laporan dan penjualan: tampil per kemasan atau dikonversi ke pcs?
- Kasir tetap tidak melihat data modal di kemasan mana pun.
- Migrasi: produk lama otomatis punya satu kemasan "pcs" isi 1.

## Acceptance

- [ ] Hasil `/grilling` dicatat di Comments dan ADR baru di `docs/adr/`.
- [ ] Tiket dipecah jadi tiket vertikal `ready-for-agent`.

## Comments
