# 02 — Harga bertingkat per jumlah

Status: needs-triage
Type: feature
Blocked by: 01 (model kemasan menentukan di level mana harga bertingkat menempel)
Jadwal: **Januari 2027** (dipindah 2026-12-21, lihat Comments). Feature freeze tetap 24 Des.

## What

Contoh: Rp1.000 untuk 1, Rp2.000 untuk 3. Ini harga per jumlah beli untuk **satu produk**, **bukan bundle formal**
(bukan paket berisi produk berbeda).

Belum siap dikerjakan. Perlu `/grilling`, hasilnya jadi ADR lalu tiket vertikal `ready-for-agent`:

- Cara hitung untuk jumlah yang tidak pas kelipatan (mis. beli 4 dengan aturan "3 = Rp2.000"): 3 pakai harga
  tingkat + 1 harga normal, atau cara lain?
- Menempel di produk (pcs) saja, atau juga per kemasan dari tiket 01?
- Profit dan margin: harga jual efektif per pcs dipakai untuk laporan profit; peringatan margin terhadap modal
  rata-rata tetap jalan per tingkat.
- Tampilan di POS dan struk: kasir perlu melihat harga tingkat yang dipakai.
- Riwayat harga: perubahan tingkat masuk riwayat harga dan audit log?

## Acceptance

- [ ] Hasil `/grilling` dicatat di Comments dan ADR baru di `docs/adr/`.
- [ ] Tiket dipecah jadi tiket vertikal `ready-for-agent`, atau tiket ini dijadwalkan ulang ke Januari dengan alasan.

## Comments

### 2026-12-21 — Dijadwalkan ulang ke Januari 2027

Alasan: tiket 01 molor (grilling 21 Des, bukan 17 Des), jadi sesuai aturan lingkup di `docs/roadmap.md` tiket ini
pindah ke Januari. Model kemasan sudah diputuskan di ADR 0009: harga bertingkat nanti menempel pada satuan dasar
dan/atau kemasan (`product_packages`), dan harga dihitung server (keputusan 5), jadi grilling tiket ini dimulai dari situ.
