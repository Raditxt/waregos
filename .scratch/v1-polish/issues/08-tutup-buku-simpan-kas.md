# 08 — Tutup Buku menyimpan hasil hitung kas

Status: resolved
Type: feature
Blocked by: None (dibangun di atas `feat/closing-bayar-hutang-api` dan `feat/closing-bayar-hutang`)
Jadwal: 2026-12-28, harus live sebelum uji akhir Rabu 2026-12-30
Lingkup: migrasi, API, web, panduan

## What

Tombol **Tutup Buku** menyimpan hasil hitung kas. Alasan keputusan: `docs/adr/0011-append-only-daily-cash-counts.md`.
Kas sistem tetap memakai rumus ADR 0010. Nomor nota di audit log pembatalan ikut di rilis API yang sama.

## Keputusan

1. **Yang disimpan:** tanggal tutup buku (WITA), kas sistem, kas aktual, catatan, siapa, dan kapan. Selisih dihitung dari
   kas aktual dikurangi kas sistem, tidak disimpan sebagai kolom.
2. **Kas aktual** adalah uang di laci setelah dikurangi modal kembalian dan ditambah uang yang diambil hari itu, sama
   seperti di `USER_GUIDE.md`.
3. **Siapa:** kasir dan admin, termasuk tutup ulang.
4. **Tanggal:** hanya hari ini dan kemarin (WITA), dicek di server. Tanggal lain hanya bisa dilihat.
5. **Tutup ulang** menambah baris. Baris terbaru berlaku, semua baris tampil di Closing.
6. **Setelah tutup,** penjualan, bayar hutang, dan pembatalan tetap jalan. Kalau kas sistem sekarang berbeda dari yang
   tersimpan di baris terbaru, muncul peringatan dengan jumlah perubahannya.
7. **Kas sistem dihitung ulang di server.** Angka dari web hanya pembanding. Kalau beda, tidak ada yang disimpan, web
   menampilkan angka baru, dan kas aktual serta catatan yang sudah diketik tidak hilang.
8. **Catatan** wajib kalau ada selisih, opsional kalau pas.
9. **Tombol** aktif kalau kas aktual sudah diisi (`0` termasuk) dan syarat 4 dan 8 terpenuhi. Jumlah transaksi tidak lagi
   dipakai, jadi hari yang isinya cuma bayar hutang bisa ditutup.

## Tabel dan migrasi

Satu migrasi `add_daily_closings`: satu tabel baru, tabel lama tidak diubah, tidak ada pengisian data lama.

| Kolom | Tipe | Isi |
|---|---|---|
| `id` | `TEXT` PK | uuid |
| `closing_date` | `DATE NOT NULL` | tanggal WITA yang ditutup |
| `expected_cash` | `DECIMAL(12,2) NOT NULL` | kas sistem hasil hitung server |
| `actual_cash` | `DECIMAL(12,2) NOT NULL` | kas aktual |
| `notes` | `TEXT` | wajib kalau ada selisih |
| `user_id` | `TEXT NOT NULL` | FK ke `users`, `ON DELETE RESTRICT` |
| `created_at` | `TIMESTAMP(3) NOT NULL DEFAULT now` | kapan ditutup |

- Indeks biasa `(closing_date, created_at)`. **Tidak unik**, karena tutup ulang menambah baris.
- `CHECK` ditulis tangan di SQL migrasi, seperti `product_packages`:
  - `actual_cash >= 0 AND expected_cash >= 0`
  - `actual_cash = expected_cash OR (notes IS NOT NULL AND btrim(notes) <> '')`
- Hak akses `waregos_app` dan `waregos_backup` otomatis dari default privileges di `deploy/sql/bootstrap-roles.sql`.
- Image API lama tetap jalan dengan tabel ini, jadi rollback cukup mengembalikan `API_IMAGE_TAG`.

## API

- `GET /api/reports/closing` mendapat tambahan `closings`: semua baris tanggal itu, terbaru dulu, berisi `id`,
  `expectedCash`, `actualCash`, `difference`, `notes`, `userName`, `createdAt`. Field lama tidak berubah.
- `POST /api/reports/closing` (`authenticate`), body `{ date, expectedCash, actualCash, notes? }`. `actualCash` wajib
  dikirim, bilangan bulat, 0 sampai 1.000.000.000. `notes` di-trim, maksimal 500 karakter. Urutan pemeriksaan:
  1. Bentuk data dan tanggal salah: 400 `VALIDATION_ERROR`.
  2. Tanggal bukan hari ini atau kemarin (WITA): 400 `CLOSING_DATE_NOT_ALLOWED`.
  3. Kas sistem berbeda dari `expectedCash`: 409 `CASH_CHANGED`, dengan `expectedCash` yang baru.
  4. Ada selisih tanpa catatan: 400 `CLOSING_NOTE_REQUIRED`.
  5. Simpan, balas 201.
- Rumus kas sistem ada di satu fungsi yang dipakai GET dan POST. Bandingkan uang dalam sen (`Math.round(x * 100)`),
  seperti di `transactions.service.ts`.
- Audit log: aksi baru `CLOSE_BOOK` (label "Tutup Buku") dengan tanggal, kas sistem, dan kas aktual. Tambahkan ke
  `ActivityAction` dan `ACTION_LABELS`.
- Pembatalan: `service.cancel` mengembalikan `invoiceNumber`, lalu route menaruhnya di `details` log
  `CANCEL_TRANSACTION`. Log lama tidak diisi ulang.

## Web

- Kirim ke `POST`, matikan tombol selama proses, lalu muat ulang data dari server setelah sukses.
- Tambah kolom catatan, daftar hasil tutup buku tanggal itu, dan peringatan keputusan 6. Kalimat "hitung ulang" hanya
  untuk hari ini dan kemarin.
- Teks "Closing selesai!" hanya dari baris yang tersimpan di server, bukan dari state lokal.
- Koneksi putus saat menyimpan: muat ulang dan cek daftarnya sebelum menekan lagi. Kalau tetap dobel, hasilnya dua baris
  yang sama dan tidak merusak angka.
- Tanggal default dan `max` memakai `shopDateString`, bukan jam perangkat. Jam tutup ditampilkan dalam WITA.
- Tambah warna badge `CLOSE_BOOK` di Audit Log.
- `USER_GUIDE.md`: "Daily closing", "Correcting a debt repayment", dan baris nota tunai lama di "Cancelling a sale".
  Buku catatan closing tetap dipakai untuk transfer selama uji paralel.

## Skenario tes

Tanggal acuan 28 Des 2026, WITA. S = kas sistem, A = kas aktual.

| # | Kejadian | Hasil |
|---|---|---|
| 1 | Tunai 500.000, bayar hutang 50.000, nota hutang 80.000. A 550.000, tanpa catatan | 201. S 550.000, selisih 0 |
| 2 | Cuma bayar hutang 20.000 + 15.000, 0 transaksi. A 35.000 | Tombol aktif, 201, S 35.000 |
| 3 | S 550.000, A 500.000 tanpa catatan | 400 `CLOSING_NOTE_REQUIRED`, 0 baris baru. Catatan berisi spasi saja juga ditolak |
| 4 | Sama, catatan "transfer Bu Sari 50.000" | 201, selisih -50.000 |
| 5 | S 550.000, A 560.000 dengan catatan | 201, selisih +10.000 |
| 6 | Layar 500.000, lalu penjualan tunai 20.000 masuk dari HP lain, baru tombol ditekan dengan A 500.000 | 409, `expectedCash` 520.000, 0 baris baru, ketikan tidak hilang |
| 7 | Web mengirim `expectedCash` 1.000 padahal hitungan server 550.000 | 409, 0 baris baru |
| 8 | Tutup dengan S 500.000 A 500.000, lalu jual tunai 20.000 | Baris tetap 500.000, S sekarang 520.000, peringatan +20.000 |
| 9 | Lanjutan 8: tutup ulang dengan A 520.000 | 2 baris, terbaru 520.000 selisih 0, baris lama tidak berubah, peringatan hilang |
| 10 | Tutup dengan S 500.000 A 500.000, lalu nota tunai 30.000 dibatalkan | Baris tetap, S 470.000, peringatan -30.000 |
| 11 | Tutup dengan S 500.000, lalu bayar hutang 25.000 | S 525.000, peringatan +25.000 |
| 12 | Tutup dengan S 500.000, lalu nota hutang 40.000 dibuat atau dibatalkan | S tetap 500.000, tidak ada peringatan |
| 13 | Salah catat bayar hutang 50.000, dikoreksi dengan Catat Hutang 50.000, lalu bayar 30.000. A 30.000 | S 80.000, selisih -50.000, catatan wajib |
| 14 | Jam 00.15 WITA 29 Des, tutup tanggal 28 Des | 201, `closing_date` 28 Des, jam tersimpan 29 Des |
| 15 | Pada 29 Des, tutup tanggal 27 Des dan 30 Des | Dua-duanya 400 `CLOSING_DATE_NOT_ALLOWED` |
| 16 | Penjualan 10.000 jam 23.59.59 tanggal 27 dan 7.000 jam 00.00 tanggal 28 | S tanggal 27 = 10.000, S tanggal 28 = 7.000 |
| 17 | A kosong, A = -1, A = `0` di hari tanpa kejadian | Kosong dan -1 ditolak, `0` diterima dengan selisih 0 |
| 18 | Kasir menutup, lalu admin menutup ulang | Dua baris dengan nama masing-masing. Tanpa token: 401 |
| 19 | Dua HP menutup hampir bersamaan dengan angka yang sama | Dua baris, yang terbaru berlaku |
| 20 | Perangkat WIB jam 23.30 tanggal 28 (00.30 WITA tanggal 29) | Closing terbuka di 29 Des |
| 21 | Batalkan nota tunai dan nota hutang | Audit log menampilkan `invoiceNumber` keduanya. Pembatalan yang gagal tidak dicatat |

Tes otomatis: tambah di `reports.service.test.ts` dan tes schema. Skenario 6–12, 18, 19, dan 21 diuji juga dengan
Postgres lokal, karena Prisma tiruan tidak menguji `CHECK` dan FK.

## Urutan rilis (Raditya, manual)

1. Buat branch API dari `feat/closing-bayar-hutang-api`. Uji migrasi di localhost, cek baris `Datasource`.
2. Merge PR API ke `main`, tunggu workflow `images` hijau. Jangan squash: commit `5a2b458` juga ada di branch web. Merge ini
   ikut men-deploy ulang web, tapi isinya belum berubah.
3. Ikuti "Release" di `deploy/README.md`: backup manual, checkout SHA, ganti tag, `dc pull`, `migrate`, `dc up -d`.
4. Cek: `/health` normal, migrasi tercatat, `GET /reports/closing` mengirim `debtPayments` dan `closings`. Jangan membuat
   penjualan uji di produksi.
5. Baru merge web. Web ini membutuhkan API baru, jadi urutannya tidak boleh dibalik.
6. Kalau web bermasalah, kembalikan web saja. API dan tabel baru aman dibiarkan.

Kalau belum lulus sampai pagi 30 Des, web yang memanggil `POST` jangan di-merge. Closing tetap memakai buku catatan.

## Out of scope

- Mengunci hari, membuka kunci, dan menghapus atau mengedit hasil tutup buku.
- Kas awal laci, uang diambil di tengah hari, shift, dan hitungan per lembar uang.
- Metode bayar hutang (tunai atau transfer): menunggu QRIS, ADR 0010.
- Penjelasan otomatis transaksi mana yang mengubah kas setelah tutup.
- Halaman riwayat closing antar tanggal, laporan selisih bulanan, dan ekspor.
- Pengingat kalau lupa tutup buku.
- Idempotency key untuk Tutup Buku.
- Mencabut hak `UPDATE`/`DELETE` di database untuk tabel ini.
- Mengisi nomor nota di log pembatalan lama.
- Keputusan apakah kasir boleh melihat profit harian. `totalProfit` di Closing tidak diubah.

## Comments

- 2026-12-28: keputusan diambil Raditya lewat sesi grilling. Belum ada kode.
- 2026-12-28: dibangun di `feat/tutup-buku-api` (migrasi, API, ADR) dan `feat/tutup-buku` (web, panduan). Belum di-merge atau dirilis.
- 2026-12-28: ditambah di `feat/tutup-buku`: pilihan tanggal saat hari berganti, dan istilah "uang awal laci". Temuan review yang ditunda ada di tiket 09-13.
- 2026-12-28: **selesai**, di-merge dan live (API PR #76, web PR #77). API produksi di `6bf70e1` dengan migrasi
  `add_daily_closings`. Dicek Raditya di produksi: `/health` normal, closing mengirim `debtPayments` dan `closings`, dan
  halaman Closing versi baru tampil. Menyimpan hasil Tutup Buku belum dicoba di produksi; itu bagian uji akhir 30 Des.
