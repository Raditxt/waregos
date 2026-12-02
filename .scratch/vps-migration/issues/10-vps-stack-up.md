# 10 — Bring up the stack on the VPS

Status: ready-for-human
Type: task
Blocked by: 08, 09; tickets 02–07 merged to `main` and the image built from `main`; hardening of the new host (session 3 Dec); ticket 10a (session 4 Dec: 1 GB memory limits on `main`, `images.yml` green on `main`, latest API image in GHCR)
Stage: 2
Schedule: 2026-12-05
ADR: 0006
Host: Nevacloud Nevalite 1GB (1 vCPU, 1 GB RAM + 2 GB swap, 20 GB NVMe), Waregos only. ADR 0005 revision 2026-12-02.

## Steps

1. Read-only clone at `/srv/waregos/repo`, `git checkout <sha>` = the API image tag.
2. `/srv/waregos/.env` from `deploy/.env.example` (strong, letters-and-digits DB passwords).
3. `docker compose up -d db`, apply `bootstrap-roles.sql`, set role passwords by hand.
4. Do **not** run `migrate` yet: the data comes with its own `_prisma_migrations` in ticket 11.
5. Memory baseline: with `db` up (and after ticket 12, `api` and `cloudflared`), record `docker stats --no-stream` and `free -m`. Target limits (ADR 0006, ticket 10a): `db` 384 MB (`shared_buffers=96MB`), `api` 256 MB, `cloudflared` 64 MB, `backup` 128 MB, total about 830 MB; **final numbers come from `docker stats` here**. If a container sits near its limit at idle, raise it in the repo and note why; do not squeeze below the targets.
6. Disk check (moved here from ticket 13), following `deploy/README.md` section "Cek disk": create `/srv/waregos/diskcheck.env` (mode 0600, `HC_DISK_URL`), install the diskcheck service and timer units, first run until the check is green, enable `waregos-diskcheck.timer`, `systemctl list-timers`. Test the alarm once with `DISK_THRESHOLD=1` until the healthchecks.io email arrives, then a normal run until it is green again.

## Acceptance

- [ ] `db` healthy.
- [ ] ADR 0008 verification (Docker bypasses UFW, so check directly): `docker compose config` shows no `ports:` on `api` and `db`; `ss -tlnp` on the host shows nothing on 3001 or 5432; `docker network inspect` on the internal network lists only Waregos containers.
- [ ] Memory baseline recorded in Comments: `docker stats --no-stream` per container and `free -m` (RAM and swap used) at idle. This is the baseline for the 70% rule; a steady > 70% means Nevalite 2GB, not tighter limits.
- [ ] Every container runs under its `mem_limit` from ADR 0006 (1 GB host values), or the change and reason are noted.
- [ ] Disk check: `/srv/waregos/diskcheck.env` is 0600 with `HC_DISK_URL`, first run green, `DISK_THRESHOLD=1` produced the healthchecks.io email, and the normal run after it is green again.

## Comments
- 2026-11-24: bloker 09 sudah lepas (VM-09 resolved; tunnel "waregos" dan route
  `api.waregos.com` sudah ada, menunggu `cloudflared` di tiket ini). Masih menunggu 08 dan tiket 06–07.
- 2026-12-02: host diganti ke Nevalite 1GB (Biznet tidak diperpanjang, habis 9 Des). Tambah baseline memori dan cek disk VM-07 (dipindah dari tiket 13) ke tiket ini.
