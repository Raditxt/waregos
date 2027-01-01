# 16 — Tab atau halaman lama di POS tidak tahu keadaan sudah berubah

Status: needs-triage
Type: bug
Blocked by: None
Prioritas: **sebelum ada lebih dari satu kasir, atau admin dan kasir bergantian di perangkat yang sama**
Lingkup: web (`app/pos/page.tsx`, `lib/pos-session.ts`, `lib/store.ts`)

## Masalah

Keranjang, kunci idempotency, dan status "belum pasti" disimpan per tab. Pengguna dibaca sekali saat aplikasi dibuka.
Kalau keadaannya berubah di tab lain, atau browser menampilkan lagi halaman lama dari cache-nya (bfcache), layar lama
tetap memakai data lama. Ketiga kejadian di bawah terbukti di lokal (1 Jan 2027, Edge, build produksi dari `65bb1cc`).

### 1. Tab duplikat membawa salinan keranjang

1. Isi keranjang dan uang, belum dibayar.
2. Duplikat tab. Keranjangnya ikut tersalin.
3. Bayar di tab pertama, lalu bayar juga di tab kedua.

Hasil: dua nota, stok 10 menjadi 8. Kunci baru dibuat saat bayar, jadi tiap tab punya kunci sendiri. Kalau tab pertama
"belum pasti", tab kedua tidak ikut terkunci.

Variasi: bayar pertama dibalas 500, lalu tab diduplikat, jadi kedua tab memegang kunci yang sama. Tab pertama membayar.
Kalau tab kedua lalu dipakai untuk pembeli berikutnya dengan barang yang sama, **struk nota lama muncul dan tidak ada
penjualan baru**.

Dari membaca kode, ini baru sejak keranjang disimpan di sessionStorage (tiket 01).

### 2. Tombol Kembali memunculkan keranjang yang sudah dibayar

1. Keranjang terisi, belum dibayar. Sesi habis saat mencari produk, lalu pindah ke halaman login.
2. Masuk lagi. Keranjang pulih, lalu dibayar.
3. Tekan Kembali sampai halaman POS lama muncul, lalu bayar lagi.

Hasil: dua nota di 3 dari 5 percobaan. Di dua lainnya browser memuat ulang halaman dan hasilnya benar. Keranjang yang
tersimpan hanya dibaca saat layar dibuka, jadi halaman dari bfcache tidak tahu keranjangnya sudah dibayar.

### 3. Keranjang pengguna sebelumnya masih terlihat

- **Dua tab:** POS kasir A terbuka di tab 1, kasir B masuk di tab 2. Tab 1 tetap menampilkan keranjang A.
- **Tombol Kembali:** sesi A habis, B masuk di tab yang sama, lalu menekan Kembali.

Hasil: B bisa melihat dan membayar keranjang A. Penjualannya tetap satu, tapi **tercatat atas nama B**. Pengguna di layar
berasal dari memori, sedangkan token dibaca dari localStorage di tiap request. Dari membaca kode, versi sebelum tiket 01
punya celah yang sama (tidak dijalankan).

## Kemungkinan

Rendah dengan satu kasir dan satu tab. Sementara ini dicegah lewat panduan: satu tab POS, jangan menduplikat tab, logout
sebelum ganti orang.

## Usulan (belum diuji)

- Pasang `storage` dan `pageshow` (`persisted`): kalau pengguna di localStorage beda dengan yang di layar, atau halaman
  datang dari bfcache, muat ulang halaman.
- Untuk tab duplikat: beri tiap tab penanda sendiri dan kosongkan keranjang salinan, atau pindahkan keranjang ke
  penyimpanan yang dipakai bersama semua tab.

Jangan sampai kunci "belum pasti" yang sekarang benar ikut lepas.

## Acceptance

- [ ] Tab yang diduplikat sebelum bayar tidak bisa membuat nota kedua untuk keranjang yang sama.
- [ ] Tab yang diduplikat setelah bayar ditolak tidak menampilkan struk nota lama untuk pembeli berikutnya.
- [ ] Tombol Kembali tidak menampilkan keranjang yang sudah dibayar.
- [ ] Setelah ganti pengguna, tab atau halaman lama tidak menampilkan keranjang pengguna sebelumnya, dan tidak ada
      penjualan yang tercatat atas nama orang lain.
- [ ] Keranjang "belum pasti" tetap terkunci setelah muat ulang dan pindah menu.

## Comments

- 2027-01-01: dibuat dari uji serangan alur checkout (tiket 01). Diputuskan Raditya: tidak menahan merge.
