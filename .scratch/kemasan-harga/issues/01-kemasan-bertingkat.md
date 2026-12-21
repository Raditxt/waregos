# 01 — Kemasan bertingkat (dus / box / pcs)

Status: resolved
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

- [x] Hasil `/grilling` dicatat di Comments dan ADR baru di `docs/adr/`.
- [x] Tiket dipecah jadi tiket vertikal `ready-for-agent`.

## Comments

### 2026-12-21 — Grilling D16 selesai (molor 4 hari dari jadwal 17 Des)

Hasil: ADR 0009 (`docs/adr/0009-packages-on-base-unit.md`, accepted). Ringkas:

- Satuan dasar = `products.unit`, stok `Int`; kemasan (`product_packages`) hanya untuk isi ≥ 2, isi dalam satuan dasar,
  flag bisa dibeli/bisa dijual, harga jual dan barcode sendiri, soft delete. Tanpa migrasi data 18 produk.
- Barcode unik lintas produk dan kemasan; barcode box = barcode pcs berarti box tanpa barcode.
- Snapshot kemasan di baris jual dan beli; `quantity` tetap satuan dasar.
- Harga jual dari server, `PRICE_CHANGED` bila beda; profit = `subtotal − modal × quantity`.
- Beli per dus: harga per kemasan sesuai nota, modal rata-rata dari subtotal, dibulatkan sekali.
- `price_history` tetap riwayat modal saja; harga jual ke audit log (backlog 15).
- Koreksi stok dan laporan tetap satuan dasar; teks bantu kemasan boleh mundur (12).
- Rilis: API dulu, web belakangan. Sampai kemasan live: produk box sementara (13), lalu dipindah (14).

Jawaban atas pertanyaan di What: tingkat tidak dibatasi dan tanpa hierarki; barcode sama tidak diizinkan;
stok opname tetap pcs; struk per kemasan dari snapshot, laporan dalam satuan dasar.

Bukti: commit `docs: ADR 0009 kemasan bertingkat dan tiket implementasi`. Tiket: 03–14 (implementasi dan rilis),
15–16 (backlog). Estimasi tiket agen 03–12: sekitar 22 jam.
