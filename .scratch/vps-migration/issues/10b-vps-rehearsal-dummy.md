# 10b — Rehearsal on the VPS with dummy data

Status: resolved
Type: task
Blocked by: 10, 06
Stage: 2 (gate before ticket 11)
Schedule: 2026-12-08 (moved from 2026-12-06, recap 7 Dec)
Estimate: 1.5 h
ADR: 0006, 0007
Host: Nevacloud Nevalite 1GB (1 vCPU, 1 GB RAM + 2 GB swap, 20 GB NVMe), Waregos only. ADR 0005 revision 2026-12-02.

## Why

The full backup round trip is proven on the real server before real data lands there. Moved here from the laptop rehearsal (ticket 08) during the PM review of 2026-11-13.

On the 1 GB host it also answers the open question from ticket 10a: does `backup` (128 MB, no swap, plaintext dump and its encrypted copy both in the 64 MB tmpfs) survive a realistic amount of data? The freeze dump is only ~44 KB, so the dummy data is sized like **one year of the shop** (365 days × 100 sales a day, 400 products; about 16 MB custom-format dump, 127 MB database).

## Steps

Wizard `wizard-vm10b.sh` (outside the repo, run on the VPS) does steps 1, 2 and 4; Raditya runs step 3 on the laptop.

1. **Throwaway database `waregos_rehearsal` in the same `db` container**, not a second Postgres: a second `db` would need its own ~384 MB on a 1 GB host, and only one stack can hold the `10.89.10.0/24` network. `CREATE DATABASE waregos_rehearsal OWNER waregos_owner`, then `deploy/sql/bootstrap-roles.sql` with the database name swapped (the roles are cluster-wide; the grants are per database).
   - `migrate` (14 migrations) with `DATABASE_URL`/`DIRECT_URL` overridden to `waregos_rehearsal` (`-e NAME` without a value, so the password stays off the command line). `prisma migrate status` first: the `Datasource` line must say `waregos_rehearsal`, otherwise stop.
   - Dummy data from `scripts/rehearsal-dummy-data.sql`, as `waregos_owner`. **Not** `seed.ts`: seed never runs on the VPS (`deploy/README.md`). Every name starts with `TEST `; login `test_admin` exists only in this database. The script refuses to run in any database other than `waregos_rehearsal`.
   - Row counts per table (`scripts/row-counts.sql`) saved as the drill comparison.
2. `docker compose run --rm --no-deps -e PGDATABASE=waregos_rehearsal backup`, to the **test** R2 bucket with the **test** healthchecks check. The test credentials live only in the wizard's shell (they override `.env` during compose interpolation); `/srv/waregos/.env` is not changed. Encrypted to the production `age` public key, so step 3 also proves the private key still works.
   - While it runs, sample memory every 0.2 s: `backup` and `db` from the container cgroup (used = current minus inactive page cache, plus the kernel `memory.peak`), host `free -m` (RAM and swap).
3. On the laptop: restore drill (`docs/restore-drill.md`) with the **test** bucket token. Comparison in step 5 is the VPS row counts from step 1, and they must match **exactly** (nothing writes to the throwaway database). Login in step 6 with `test_admin`.
4. After the drill passes: `DROP DATABASE waregos_rehearsal WITH (FORCE)`, `CHECKPOINT`, then confirm only `postgres`, `template0`, `template1`, `waregos` remain, `waregos` still has 0 tables, no leftover `compose run` containers, and the dummy SQL is gone from the server. The encrypted dummy object may stay in the test bucket (test bucket has no lock) or be deleted from the R2 dashboard.

## Acceptance

- [x] Backup → restore → row counts match.
- [x] Throwaway database removed; the production database is still empty.
- [x] Peak memory during the backup run noted (`backup` and `db` from the cgroup samples, `free -m` RAM and swap). If the host swaps hard, note it for the upgrade rule.
- [x] Dump size noted, and `backup` stayed under its 128 MB limit with the one-year dummy data (no exit 137). If not, raise the limit or tmpfs in the repo and note why (ADR 0006: do not squeeze below the targets).

## Comments
- 2026-12-02: jalan di host baru (Nevalite 1GB). Tambah catatan memori puncak saat backup.
- 2026-12-08: direvisi untuk host 1 GB sebelum dijalankan. DB buangan = database `waregos_rehearsal` di container
  `db` yang sama (bukan Postgres kedua: RAM dan subnet `10.89.10.0/24`). Data dummy dari
  `scripts/rehearsal-dummy-data.sql`, bukan `seed.ts` (seed tidak pernah jalan di VPS), volumenya setara
  satu tahun toko supaya limit `backup` 128m dan tmpfs 64m teruji (pertanyaan terbuka dari 10a).
  Uji lokal Postgres 17.11: isi 22 detik, database 127 MB, dump 16,1 MB, 109 baris daftar isi.
- 2026-12-08: selesai (D5). Repo dan image `712a98144b1ba61ba8f0682c70dd129221a5f535`, wizard di luar repo.
  - VPS: `waregos` 0 tabel sebelum dan sesudah. `waregos_rehearsal` dibuat, bootstrap tanpa error,
    `migrate` 14 migrasi (Datasource dicek dulu), data dummy 86 detik (36.500 transaksi, 109.544 item,
    111.664 pergerakan stok, 126 MB). Semua nama berawalan TEST.
  - Backup ke bucket uji: `waregos-20261208-053250Z.dump.age`, 16.104.492 byte, 109 baris daftar isi,
    9 detik, exit 0, ping sukses terkirim (tidak ada peringatan ping di log).
  - Memori puncak selama backup (47 sampel): `backup` 98,3 MiB terpakai / 128 MiB (77%), `memory.peak`
    99,6 MiB; `db` 230,6 / 384 MiB; host used 591 / 961 MiB, swap 32 → 44 MiB (tidak swap berat).
  - **Temuan:** saat enkripsi, dump plaintext dan salinan `.age` ada bersamaan di tmpfs (sekitar 2 × ukuran
    dump), dan tmpfs dihitung ke limit 128m. Sisa ruang sekitar 28 MiB, jadi dump sekitar 25–30 MB bisa kena
    OOM. Data asli sekarang sekitar 44 KB. Usulan: kalau dump produksi lewat 10 MB, naikkan `backup` ke 192m
    dan tmpfs `/work` ke 96m (jangan diperketat, ADR 0006).
  - Laptop: restore drill (`docs/restore-drill.md`, token bucket uji, kunci `age` produksi) lolos dalam
    sekitar 1 menit. Hasilnya 109 baris daftar isi, tepat satu error yang diharapkan, `migrate status`
    14 migrasi up to date, dan jumlah baris 14 tabel sama persis dengan VPS. Login `test_admin` lewat API
    OK (`/api/auth/me` 200), lalu `down -v` bersih.
  - Bersihkan: `DROP DATABASE waregos_rehearsal WITH (FORCE)`. Yang tersisa hanya `postgres`, `template0`,
    `template1`, `waregos`, dan `waregos` tetap 0 tabel. Tidak ada container `compose run` tersisa, dan
    script dummy sudah dihapus dari server. Setelah bersih: `db` 122 / 384 MiB, host used 507 / 961 MiB,
    swap 111 MiB, disk 34%. Objek dummy terenkripsi masih ada di bucket uji (tanpa lock, boleh dihapus).
