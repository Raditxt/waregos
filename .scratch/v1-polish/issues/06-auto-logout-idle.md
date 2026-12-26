# 06 — Auto-logout setelah 15 menit tanpa aktivitas

Status: needs-info
Type: task
Blocked by: -
Jadwal: belum ada. Feature freeze berlaku sejak 24 Des 2026, jadi butuh izin PM kalau masuk sebelum v1 selesai.
Branch: sendiri

## Why

Belum ada batas idle: token admin berlaku 12 jam dan kasir 7 hari (`apps/api/src/modules/auth/auth.route.ts`).
Perangkat yang ditinggal di toko tetap terbuka untuk siapa saja.

## Keputusan

- 15 menit untuk admin dan kasir (Raditya, 26 Des 2026).
- Hanya di web. Umur token di API tidak diubah: memendekkan token akan mengeluarkan kasir yang sedang aktif.
- Aktivitas = klik/sentuh, ketikan, dan scroll. Gerakan mouse saja dan request API tidak dihitung.

## What

1. **Logika murni di `apps/web/src/lib/idle.ts`.** Dari waktu aktivitas terakhir dan waktu sekarang, hasilnya
   `active`, `warning` (mulai menit ke-14) atau `expired` (mulai menit ke-15). Nilai yang kosong, rusak, atau di masa
   depan dianggap aktif sekarang, supaya sesi yang sudah ada saat rilis tidak langsung keluar.
2. **Waktu aktivitas terakhir di `localStorage`**, supaya semua tab berbagi nilai. Tulis paling sering tiap 5 detik.
3. **Pemeriksaan di `components/layout/app-shell.tsx`**: saat halaman dibuka, berkala, dan saat tab terlihat lagi.
   Bandingkan waktu, jangan mengandalkan satu `setTimeout` 15 menit, karena timer bisa berhenti saat tablet tidur.
4. **Periksa `expired` sebelum mencatat aktivitas baru.** Sentuhan pertama setelah tablet bangun tidak boleh
   menghidupkan lagi sesi yang sudah lewat batas.
5. **Peringatan di menit ke-14**: "Kamu akan keluar dalam 1 menit karena tidak ada aktivitas.", dengan tombol
   "Tetap masuk". Aktivitas di tab lain juga menutup peringatan.
6. **Di menit ke-15** panggil `logout()` dari `lib/store.ts`, arahkan ke login, dan tampilkan pesan "Kamu keluar
   otomatis karena 15 menit tidak ada aktivitas."
7. **Login yang berhasil mereset waktu**, supaya pengguna tidak langsung keluar lagi. `logout()` menghapusnya.
8. Perbarui `USER_GUIDE.md` (bahasa Inggris, label UI tetap Indonesia), dan daftarkan skrip tes baru di `CLAUDE.md`.

## Batasan yang diterima

- Keranjang POS hanya ada di memori halaman, jadi hilang saat auto-logout. Menyimpan keranjang di luar tiket ini.
- Token lama tetap berlaku di server sampai kedaluwarsa. Tiket ini melindungi perangkat yang ditinggal, bukan token
  yang dicuri.

## Acceptance

- [ ] PM menyetujui jadwalnya.
- [ ] `apps/web/src/lib/idle.test.ts` lulus: batas menit ke-14 dan ke-15, serta nilai kosong, rusak dan masa depan.
- [ ] Admin dan kasir yang idle 15 menit kembali ke login dengan pesan alasannya.
- [ ] Peringatan muncul di menit ke-14, dan "Tetap masuk" memperpanjang sesi.
- [ ] Dua tab: aktif di satu tab menjaga tab lain tetap masuk.
- [ ] Tab ditutup atau perangkat tidur lebih dari 15 menit: saat dibuka lagi langsung ke login, dan sentuhan pertama
      tidak memperpanjang sesi.
- [ ] Login ulang setelah auto-logout tidak langsung mengeluarkan pengguna.
- [ ] Kasir yang terus bertransaksi lebih dari 15 menit tidak keluar.
- [ ] `cd apps/web; npx tsc --noEmit` dan `npm run build` lulus.
- [ ] `USER_GUIDE.md` dan `CLAUDE.md` diperbarui.

Untuk uji manual, pendekkan durasi sementara di lokal dan jangan di-commit.

## Comments
