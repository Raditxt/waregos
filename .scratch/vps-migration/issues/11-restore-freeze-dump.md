# 11 — Restore the freeze dump on the VPS

Status: ready-for-human
Type: task
Blocked by: 01, 10, 10b
Stage: 3
Schedule: 2026-12-07
ADR: 0006
Host: Nevacloud Nevalite 1GB (1 vCPU, 1 GB RAM + 2 GB swap, 20 GB NVMe), Waregos only. ADR 0005 revision 2026-12-02.

## Steps

1. Copy the **encrypted** freeze dump from ticket 01 to the VPS, decrypt on the laptop side or in a tmpfs only. The private key never stays on the VPS.
2. `pg_restore` into the empty database **as `waregos_owner`**, `--no-owner --no-acl`. No `migrate deploy` beforehand.
3. Remove every plaintext copy.

## Acceptance

- [ ] `migrate` profile (`prisma migrate status`) reports 14 applied, none pending.
- [ ] Row count per table equals the counts recorded in ticket 01.
- [ ] `waregos_app` and `waregos_backup` can read every table without manual grants.
- [ ] Note in `docs/history.md`.

## Comments

- 2026-11-15 (dari VM-01): restore dump (`--schema=public`) ke database kosong harus
  menerima **tepat satu** error, `schema "public" already exists`; error lain berarti
  restore gagal. Bootstrap role wajib `GRANT CREATE ON SCHEMA public TO waregos_owner`,
  kalau tidak restore sebagai `waregos_owner` gagal membuat tabel.
- 2026-12-02: jalan di host baru (Nevalite 1GB).
