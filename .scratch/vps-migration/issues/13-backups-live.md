# 13 — Backups live and first restore drill

Status: resolved
Type: task
Blocked by: 11, 06
Stage: 5 (**cutover gate**)
Schedule: 2026-12-09 (backup + alarm), 2026-12-10 (restore drill)
ADR: 0007
Host: Nevacloud Nevalite 1GB (1 vCPU, 1 GB RAM + 2 GB swap, 20 GB NVMe), Waregos only. ADR 0005 revision 2026-12-02.

## Steps

Order: backups and the alarm first (11 Dec), then the restore drill from production R2 (12 Dec). The drill is the cutover gate. The disk check moved to ticket 10.

1. Install `waregos-backup.timer`, enable, `systemctl list-timers`.
2. Manual run once; check the object in R2 and the success ping.
3. Let the timer run: **at least 4 consecutive scheduled runs (about 24 h)**, all on time in healthchecks.io.
4. Prove the alarm: make one run fail on purpose (e.g. wrong backup password for one run, or force `/fail`) → the **email** notification arrives (email only; Telegram was dropped in VM-09). Restore the setting and confirm the next run is green.
5. Confirm the disk check from ticket 10 is still green in healthchecks.io.
6. Restore drill on the laptop from a **production** R2 object (runbook from ticket 06).

## Acceptance

- [x] ≥ 4 consecutive scheduled runs succeeded.
- [x] Deliberate failure produced an email notification.
- [x] Disk check (installed in ticket 10) still green.
- [x] Drill passed: row counts match the VPS, migrations 14/14, API logs in.
- [x] Drill recorded in `docs/history.md`; roadmap stage 5 marked done.

## Comments
- 2026-12-02: cek disk dipindah ke tiket 10. Urutan: backup + alarm (9 Des), lalu restore drill dari R2 produksi (10 Des) = gerbang cutover. Backup, alarm dan restore drill tidak pernah dipotong; kalau molor, tanggal cutover yang digeser.
- 2026-12-09: jadwal digeser 2 slot (VM-10b dan VM-11 selesai 8 dan 9 Des). Backup + alarm Jum 11 Des, restore drill dari R2 produksi Sab 12 Des.
- 2026-12-14: bagian 2 selesai (D9), gerbang cutover lulus. Drill di laptop 9/9 lulus, sekitar 10 menit dengan wizard.
  - Objek `waregos-20261213-231803Z.dump.age` (43.907 byte, run terjadwal pertama timer VPS, umur 6,4 jam saat
    ditarik) dari bucket **produksi** dengan token laptop read-only. Objek terjadwal berikutnya
    (`waregos-20261214-052934Z`) umur 0,2 jam, jadi timer jalan.
  - Image API dan backup `712a981`, Postgres `17.11-bookworm`. Restore sebagai `waregos_owner`: 109 baris
    daftar isi, tepat satu error `schema "public" already exists`, `pg_restore` exit 1.
  - `prisma migrate status`: 14 migrasi, up to date.
  - Jumlah baris 14 tabel identik dengan VPS (dihitung 05:31:52Z): users 1, categories 9, units 7, products 18,
    activity_logs 80, _prisma_migrations 14, semua tabel transaksi 0.
  - Login admin lewat API OK, `/api/auth/me` 200. `down -v` bersih.
  - Catatan: (1) bug wizard di PS 5.1 (tanda kutip ganda di argumen docker terpotong), bukan runbook;
    (2) shell VPS tidak punya alias `dc`, jadi baris pembanding VPS di `docs/restore-drill.md` langkah 5
    sekarang memakai perintah lengkap; (3) percobaan pertama salah ketik nama bucket produksi (403), dibetulkan.
- 2026-12-15: bagian 1 selesai (D8). SHA di VPS tetap `712a98144b1ba61ba8f0682c70dd129221a5f535`.
  - Sesi pasang 13 Des 20:56-20:59Z (Sen 14 Des 03:56-03:59 WIB), 11/11 lulus. Kredensial produksi (token R2
    VPS Object Read & Write hanya bucket produksi, nama bucket, URL ping check `waregos-backup`) ditulis ke
    `/srv/waregos/.env` (0600); VM-10b dan VM-11 hanya memakai bucket uji di memori. Unit
    `waregos-backup.service` dan `.timer` dipasang dari repo tanpa perubahan.
  - Run manual lewat `systemctl start`: `waregos-20261213-205757Z.dump.age`, 43.907 byte, 109 baris daftar isi,
    6 detik, objek terlihat di R2, check `waregos-backup` hijau.
  - Insiden: percobaan pertama gagal di "unggah ke R2" dengan 403 karena access key yang diketik bukan milik
    token VPS. Setelah diketik ulang, sukses. Run gagal itu juga mengirim `/fail` (email DOWN).
  - Uji alarm 20:58:21Z: satu run `docker compose run -e PGPASSWORD=<salah>` (`.env` tidak diubah) gagal di
    "koneksi database" (exit 2), email DOWN diterima. Run pemulihan lewat `systemctl` 20:58:54Z sukses, email UP.
  - **Keputusan: uji alarm sebelum timer dinyalakan.** Timer baru di-enable setelah uji alarm (Sen 14 Des
    03:59 WIB), supaya kegagalan sengaja tidak memutus hitungan run terjadwal berturut-turut. Langkah uji
    dicatat di `deploy/README.md`.
  - Sesi cek 15 Des 09:48Z, 8/8 lulus: 6 run terjadwal sukses berturut-turut, 0 gagal (06:18, 12:29, 18:20 WIB
    14 Des; 00:23, 06:01, 12:18 WIB 15 Des), semua 1-29 menit setelah slot 00/06/12/18, jarak antar run
    338-376 menit. Semua `.age` 43.907 byte dan keenam objek ada di R2.
  - Check `waregos-backup` dan `waregos-disk` hijau, disk 35%.
  - Memori: `api` 88/256 MiB, `db` 33/384, `cloudflared` 20/64; host 469/961 MiB (49%), swap 223 MiB. Di bawah
    aturan 70%. Saat sesi pasang: host 471/961 MiB, swap 208 MiB.
