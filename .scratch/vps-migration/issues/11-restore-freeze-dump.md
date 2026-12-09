# 11 — Restore the freeze dump on the VPS

Status: resolved
Type: task
Blocked by: 01, 10, 10b
Stage: 3
Schedule: 2026-12-09 (moved from 2026-12-07, recap 7 Dec)
ADR: 0006
Host: Nevacloud Nevalite 1GB (1 vCPU, 1 GB RAM + 2 GB swap, 20 GB NVMe), Waregos only. ADR 0005 revision 2026-12-02.

## Steps

Wizard `wizard-vm11.sh` (outside the repo, run on the VPS) does every step.

1. Copy the **encrypted** freeze dump from ticket 01 to the VPS and check its SHA256 against ticket 01. Decrypt only inside the `backup` container: the `age` private key is typed hidden into the wizard and piped over stdin into the container's tmpfs `/work`, where the plaintext dump is written too. The private key never stays on the VPS.
2. `pg_restore` into the empty database **as `waregos_owner`**, `--no-owner --no-acl`. No `migrate deploy` beforehand.
3. Remove every plaintext copy (the tmpfs goes away with the `--rm` container) and the encrypted copy on the VPS.
4. Lead note 2026-12-07: run the real `backup` job once on the restored data (test R2 bucket, production `age` public key) and record the dump size (must stay well under ~30 MB) and the peak memory of `backup` (128 MB, no swap; not yet tested with real data).

## Acceptance

- [x] `migrate` profile (`prisma migrate status`) reports 14 applied, none pending.
- [x] Row count per table equals the counts recorded in ticket 01.
- [x] `waregos_app` and `waregos_backup` can read every table without manual grants.
- [x] Dump size and peak memory of `backup` with real data recorded.
- [x] Note in `docs/history.md`.

## Comments

- 2026-11-15 (dari VM-01): restore dump (`--schema=public`) ke database kosong harus
  menerima **tepat satu** error, `schema "public" already exists`; error lain berarti
  restore gagal. Bootstrap role wajib `GRANT CREATE ON SCHEMA public TO waregos_owner`,
  kalau tidak restore sebagai `waregos_owner` gagal membuat tabel.
- 2026-12-02: jalan di host baru (Nevalite 1GB).
- 2026-12-09: selesai (D6). Repo dan image tetap `712a98144b1ba61ba8f0682c70dd129221a5f535` (tidak ada
  perubahan migrasi sejak itu), wizard di luar repo, laporan di `/srv/waregos/vm11-hasil.txt`.
  - Freeze dump `.age`: 43.778 byte, SHA256 cocok dengan tiket 01. `waregos` 0 tabel sebelum restore.
  - Restore sebagai `waregos_owner` di container `backup`: plaintext 43.578 byte, 109 baris daftar isi,
    tepat satu error `schema "public" already exists`, 4 detik. Puncak `backup` 9,8 MiB, `db` 38,9 MiB.
  - `prisma migrate status`: 14 migrasi, `Database schema is up to date!`; `_prisma_migrations` 14 selesai,
    0 gagal, 0 rolled back.
  - Jumlah baris sama dengan tiket 01: users 1, categories 9, units 7, products 18, activity_logs 77,
    _prisma_migrations 14; 8 tabel lain 0. Database 8,4 MB.
  - Hak akses: `SET ROLE waregos_app` dan `SET ROLE waregos_backup` membaca semua 14 tabel dengan hasil sama
    persis. Semua tabel milik `waregos_owner`; `waregos_app` punya SELECT/INSERT/UPDATE/DELETE tanpa
    TRUNCATE; `waregos_backup` tidak bisa menulis. Tidak ada sequence (semua id UUID). Tanpa grant manual.
  - Backup data asli ke bucket uji: `waregos-20261209-021316Z.dump.age`, 43.788 byte, 109 baris daftar isi,
    5 detik, exit 0. Puncak `backup` 59,0 MiB / 128 (46%), `memory.peak` 60,4 MiB; `db` 43,2 / 384 MiB;
    host used 450 / 961 MiB, swap 151 MiB (tidak naik).
  - **Temuan:** sekitar 60 MiB adalah beban tetap job backup (proses `pg_dump`, `age`, `rclone`), bukan data.
    Cocok dengan VM-10b: 60 + 2 × 16 MB dump ≈ 100 MiB. Aturan dari 10b tetap: kalau dump produksi lewat
    10 MB, naikkan `backup` ke 192m dan tmpfs `/work` ke 96m. Dump asli sekarang 44 KB, jauh di bawah.
  - Swap host sudah 156 MiB sebelum mulai (111 MiB setelah VM-10b); tidak naik selama restore dan backup.
    Diukur lagi setelah VM-12.
  - Bersih: freeze `.age` dihapus dari server, tidak ada container `compose run` tersisa, disk 34%.
    Objek backup di bucket uji berisi data asli (terenkripsi), jadi dihapus dari dashboard R2 (bucket uji
    tanpa lock). `api` dan `cloudflared` belum jalan (VM-12).
