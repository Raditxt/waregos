# 07 — Web: batalkan penjualan (khusus admin)

Status: resolved
Type: feature
Blocked by: None
Jadwal: 2026-12-27
Estimasi: 3 jam
Lingkup: web saja, API tidak diubah

## What

Admin bisa membatalkan penjualan yang salah dari web. API-nya sudah ada: `PATCH /api/transactions/:id/cancel`
(`adminOnly`, tanpa body). Daftar nota diambil dari `GET /api/transactions` (`dateFrom`, `dateTo`, `page`, `limit`).

## Keputusan

1. **Halaman baru khusus admin**, meniru `apps/web/src/app/audit/page.tsx`. Daftarkan di `navItems` (`sidebar.tsx`) dan
   `ADMIN_ONLY_ROUTES` (`app-shell.tsx`). Kasir tidak melihat menunya dan dialihkan kalau membuka URL-nya.
2. **"Hari ini" memakai WITA**, dari `shopDateString` (`@waregos/utils`), bukan jam perangkat. Di perangkat WIB, batasnya
   jam 23.00. Jam nota juga ditampilkan dalam WITA.
3. **Tombol batal** hanya untuk nota `COMPLETED` dengan metode berikut:

   | Metode | Tombol batal |
   |---|---|
   | `CASH` | Hanya nota hari ini (WITA) |
   | `DEBT` | Tanggal berapa pun; omzet tanggal nota itu ikut berubah |
   | Lainnya (`TRANSFER`, `QRIS`) | Tidak ada |

4. **Nota tunai sebelum hari ini** tetap terlihat, tanpa tombol, dengan keterangan untuk lapor ke Raditya. Raditya yang
   memutuskan dan membatalkannya manual lewat API. Alasannya: kas sistem tanggal itu akan turun padahal sudah dihitung,
   dan uang yang keluar dari laci hari ini tidak tercatat.
5. **Alur harian:** kasir mengembalikan uang dan mencatat nomor nota. Malamnya admin membatalkan nota itu dulu, baru
   menghitung kas di Closing.
6. **Mencari nota:** satu pilihan tanggal (default hari ini, WITA) dengan pagination.
7. **Modal konfirmasi** meniru `handleDelete` di `apps/web/src/app/products/page.tsx`, dengan isi lebih lengkap: nomor
   nota, jam, total, metode, barang, dan akibatnya (tunai "kembalikan Rp X", hutang "hutang berkurang Rp X"). Tombolnya
   "Ya, Batalkan Nota" dan "Kembali".
8. **Daftar dimuat ulang** setelah sukses maupun gagal. Kalau koneksi putus, status di daftar menunjukkan apakah
   pembatalan sebenarnya sudah masuk.

## Batasan yang diterima

- Aturan metode dan tanggal hanya dijaga di web. API tetap menerima semua nota `COMPLETED` dari admin, dan jalur manual di
  keputusan 4 bergantung pada itu.
- API menolak pembatalan nota hutang kalau total saldo pelanggan lebih kecil dari nilai nota. Web cukup menampilkan
  pesannya.

## Acceptance

- [x] Admin bisa membuka halaman dari sidebar. Kasir tidak bisa, dan API membalas 403 untuk token kasir.
- [x] Nota tunai hari ini dibatalkan: status berubah, stok kembali, dan kas di Closing turun sebesar total nota.
- [x] Nota tunai kemarin tidak punya tombol; nota hutang kemarin punya.
- [x] Nota dengan metode selain `CASH` dan `DEBT` tidak punya tombol, termasuk nota hari ini.
- [x] Nota yang sudah `CANCELLED` atau `REFUNDED` tidak punya tombol.
- [x] Batas hari benar pada 23.59 dan 00.00 WITA, termasuk saat perangkat memakai WIB.
- [x] Halaman yang dibiarkan terbuka lewat tengah malam mengecek ulang tanggal saat tombol konfirmasi ditekan.
- [x] Nota hutang dibatalkan: saldo pelanggan turun. Kalau ditolak karena saldo kurang, pesan API tampil dan nota tetap
      `COMPLETED`.
- [x] Nota yang sama dibatalkan dari dua tab: yang kedua menampilkan error, daftar dimuat ulang, dan stok tidak dobel.
- [x] Tombol konfirmasi mati selama proses, dan gagal memuat daftar memunculkan toast.
- [x] Nota kemasan tampil benar di modal, misalnya "2 × Box isi 5", bukan 10 box.
- [x] Tabel dan modal nyaman dipakai di layar HP.
- [x] `cd apps/web; npx tsc --noEmit`, `npm run lint`, dan `npm run build` lulus. Semua uji dilakukan di localhost.
- [x] `USER_GUIDE.md` ("If you make a mistake" dan "Cancelling a sale") serta `docs/roadmap.md` diperbarui.

## Out of scope

- Perubahan API. Nomor nota di `details` audit log `CANCEL_TRANSACTION` dikerjakan terpisah dan ikut rilis API 28 Des.
  Pembatalan sebelum rilis itu tercatat tanpa nomor nota.
- Pencarian nomor nota dan nama pelanggan di daftar.
- Pembatalan sebagian barang dalam satu nota.
- Penghapusan data lama. Data uji produksi sudah dihapus 21 Des (`docs/history.md`). Kalau masih ada yang tersisa di
  produksi, Raditya yang menghapusnya manual, setelah backup dan sebelum Saldo Awal 31 Des.

## Comments

- 2026-12-27: keputusan diambil Raditya lewat sesi grilling. Belum ada kode.
- 2026-12-27: dibangun di branch `feat/batalkan-penjualan-web` (halaman `/transactions`, menu Daftar Nota) dan diuji di
  localhost dengan database sekali pakai. Batas 23.59/00.00 WITA dan perangkat WIB dibuktikan lewat
  `cancellation.test.ts`; lewat tengah malam disimulasikan dengan menggeser jam browser. Layar HP baru lewat emulasi
  375 px. Sisa: uji manual Raditya di HP asli, lalu merge.
- 2026-12-27: **selesai**, di-merge dan live (PR #72). Diuji ulang lewat browser dengan API dan Postgres asli di stack
  Docker sekali pakai: akses kasir, batal tunai dan hutang, dua tab, nota kemarin, fokus keyboard di modal, dan ukuran
  tablet, semuanya lulus (angka sebelum dan sesudah ada di isi PR). Tampilan di layar HP dicek Raditya: aman.
