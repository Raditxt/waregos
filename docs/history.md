# History

What has happened in this project and what we learned. Newest at the bottom. Decisions with lasting impact are also recorded in `docs/adr/`.

## Phases 0–6 (Sep–Oct 2026)

- Monorepo (Turborepo + npm workspaces), Prisma schema, Fastify REST API, Next.js dashboard.
- JWT auth, login rate limit (5/min), role filtering (cashier never sees buy price), route guards, margin alert.
- Expiry alerts, daily closing with cash reconciliation, activity log, dead-stock detection, price history, customer debt (hutang) integrated in POS.
- Refactor: modules (`audit`, `debt`, `users`, ...), shared response helpers, logger, typed Prisma results, no `any`.
- UI redesign (orange `#f97316` + amber `#f59e0b`, dark/light theme, hover-pin sidebar).
- A Flutter Android app was built in this period and later removed (see 2026-11-02).

## Pre-deploy integrity work (Oct 2026)

- Atomic stock updates in SQL (`updateMany where stock >= qty`), stable product ordering in transactions, idempotency key on checkout, `CHECK (stock >= 0)`.
- Debt ledger rewritten as append-only with `DEBT` / `PAYMENT` / `CANCEL` and a per-customer advisory lock.
- `tokenVersion` on users: deactivate, reset and change-password revoke all sessions. Constant-time login, bcrypt cost 12, passwords 8–72 chars.
- Shop-timezone (WITA, UTC+8) day boundaries in `packages/utils`.

## First production deploy (Oct 2026)

- Database: Supabase (region India, `ap-south-1`), app role `waregos_app` with DML only, `anon`/`authenticated` access revoked.
- API: Railway Hobby, `apps/api/Dockerfile` (3-stage, smoke test at build).
- Web: static export on Cloudflare Pages (`https://waregos.pages.dev`), connected to GitHub.
- Backups: GitHub Actions `db-backup.yml`, daily, read-only `waregos_backup` role, `age` encryption, 90-day retention. Restore drill passed.
- Security: `@fastify/helmet`, CORS allowlist from `CORS_ORIGINS`, trust-proxy as a CIDR list (not `true`) after a VPN test showed a proxy hop being logged as the client IP. 16-check `scripts/security-suite.ps1` all OK. UptimeRobot on `/health` and the web.
- 2026-10-21 Railway security incident: rotated the Supabase DB password, `JWT_SECRET` and the `waregos_app` password, bumped `tokenVersion` for all users, revoked Railway's GitHub App access, 2FA on GitHub, Supabase, Cloudflare and Railway.

## Restock policy, M1 (2026-10-26 to 2026-11-02)

Branch `feat/restock-policy`, merged to `main` as `38117c5`.

- Slice 1: migration `restock_policy_fields` (`PurchaseKind`, `StockAdjustmentReason`, `purchases.kind`, `purchases.supplier_ref`, `purchase_items.expiry_date`, `stock_movements.reason`, `stock_movements.unit_cost`). `prisma migrate dev --create-only` ran twice, so there are two folders with that name; the first (`20261026083052`) is empty. Keep both.
- Slice 2: moving-average cost in one atomic `UPDATE`, opening stock (`OPENING`), expiry per line (`YYYY-MM` = last day of month), supplier by name, supplier reference; purchases admin-only. 21/21 API checks.
- Slice 3: `POST /api/stock/adjustments` (reason + unit cost, never below zero) and `POST /api/stock/cost-corrections` (reason required, writes price history and audit log). Product edit can no longer change stock or buy price. 22/22 checks.
- Slice 4: expiry layers derived from purchase lines (`shared/expiry-layers.ts`), warnings per layer. Pure-function tests plus 12 API checks.
- Slice 5: web — new Purchases page (opening-stock mode, batches, cost/margin preview), stock and cost correction dialogs, expiry chips with write-off, dashboard fetch loop fixed, stock-movement labels fixed. Manual checks 1–9 passed.
- Security fixes found on the way: purchases, dead-stock, purchase-history, stock-movements and top-products are now `adminOnly` (they leaked cost data to cashiers); report query params are validated. 11/11 checks.

## 2026-11-02: mobile app removed

- The Flutter app and the API's mDNS broadcast (`bonjour-service`) were removed. Web is the only client. Tag `mobile-archive` keeps the old code.
- Lesson: `git add -A` after `git rm -r apps/mobile` swept in untracked Flutter build output (162 files, one 75 MB). Use `git add -u` for deletions.
- Lesson: the folder would not delete while Dart, Gradle (java) and adb processes held it.

## 2026-11-02: production migration and accidental web release

- Manual backup run `41410478927` succeeded before touching production.
- First `prisma migrate status` attempts silently hit `localhost:5432` because the connection-string variable was empty and Prisma fell back to `.env`. Lesson: always read the `Datasource` line.
- Applied migrations 13 and 14 to Supabase; verified 14 rows in `_prisma_migrations`, 5 new columns, 2 new enum types.
- Merging `feat/restock-policy` to `main` auto-deployed the new web to Cloudflare while the API was still old. Rolled production back to `922097cf` and turned automatic production deployments off. Lesson: `main` is not production; merging is a release.
- Local CORS failed because `CORS_ORIGINS` was missing from the local API `.env`.
- `npm audit --omit=dev`: nothing that blocks release; plan in `docs/roadmap.md` (`chore/deps`).

## 2026-11-02: hosting decision

- Railway is not on a paid plan; about 12 days of credit left.
- Decided: Hostinger VPS (KVM 1, Indonesia) for the API **and** Postgres, Cloudflare Tunnel instead of open ports, web stays on Cloudflare Pages. See ADR 0005. Dalang.io was considered and rejected for Waregos (shared IPv4 with only port 80, unclear SSH and virtualization), but may host experiments.
- One domain per project; Waregos gets its own domain.
- Until cutover, production receives catalog data only.

## 2026-11-03: moving to Claude Code

- Work moves from chat to Claude Code with the Matt Pocock and Karpathy skill sets. `CLAUDE.md` holds the rules; this file, `docs/roadmap.md` and `docs/adr/` hold the context.

## 2026-11-09: VPS provider and size

- Hostinger dropped: its cheap price needs 12–24 months paid upfront.
- Considered skipping the VPS (wasteful for one project). Decided to share one VPS with TahuHak instead, which makes it cheaper per project than Railway.
- TahuHak's own review showed a 2 GB plan cannot hold both projects safely. Chose Biznet Gio NEO Lite MS 4.2 (2 vCPU, 4 GB, 60 GB, Rp154.290/month incl. VAT). ADR 0005 revised.
- Cost is split between the shop and the other project; details are kept outside the repo.
- No Railway bridge: if the move slips past ~2026-11-14, only catalog entry pauses.

## 2026-11-10: server hardening, repo goes public

- VPS active since 2026-11-09 (Ubuntu 24.04), shared with TahuHak.
- Hardening done: UFW allowing SSH only and enabled at boot, key-only SSH with root login disabled, fail2ban, unattended-upgrades, 2 GB swap, Docker + Compose from Docker's official repository. Compose stack, migrations, DB roles, tunnel and backups are still to do.
- The repo was made public after a `gitleaks` scan of the full history came back clean. From now on no server details (IP, usernames, key names) and no cost split go into the repo.
- README rewritten (UTF-8, WIP status, fixed links).
- Backup workflow artifact retention reduced to 7 days (`9a554d6`); the artifacts are `age`-encrypted, but a public repo should keep as few as possible.

## 2026-11-11: domain and migration plan

- Bought `waregos.com` at Cloudflare Registrar (DNSSEC, WHOIS privacy, auto-renew on). Why `.com`: it renews at the same price every year ($11.17); the cheaper `.app` and `.org` offers were first-year promos only.
- Subdomains: `api.` for the API through Cloudflare Tunnel, `app.` for the web (Cloudflare Pages custom domain, attached at cutover), root and `www.` for an explainer website later, `demo.` for a demo system after v1. No DNS record points at the server's IP. ADR 0005 revised.
- Migration flow: Compose stack on the VPS → dump `public` from Supabase and restore → API live on `api.waregos.com` → backups to R2 with alarm and restore drill → cutover (web on `app.waregos.com`, `CORS_ORIGINS=https://app.waregos.com`, `waregos.pages.dev` kept until stable).
- Extra tickets: `.max()` limits on Zod string/array inputs and an explicit Fastify `bodyLimit`.
- Cutover is gated by working backups and a passed restore drill, not by the domain. Target v1: mid-January 2027, at about 5 hours of work per week. Dates per stage in `docs/roadmap.md`.

## 2026-11-13: deploy, backup and client-IP decisions

- Grilling session (docs only, no `deploy/` files yet). Production Supabase is PostgreSQL 17.11; the VPS pins `postgres:17.<n>` at or above it.
- ADR 0006 (deploy stack): public GHCR images tagged by commit SHA, built from `main`; manual release (backup, migrate, change tag) with expand/contract migrations, otherwise rollback = restore; VPS checkout at the image SHA; four DB roles with default privileges; fixed internal subnet outside Docker's default pool.
- ADR 0007 (backups): host systemd timer every 6 h, plaintext only in tmpfs, existing `age` key, R2 with 30-day bucket lock, healthchecks.io alarm, monthly restore drill on the laptop.
- ADR 0008 (client IP): trust only the internal subnet via `TRUST_PROXY_CIDRS`, production refuses to start without it; `CF-Connecting-IP` only if the proofs fail. Rests on the invariant that the API has no published port.
- Freeze dump moved to 14–15 Nov, right after Railway stops, to avoid Supabase auto-pause.
- Code PRs now go to `main` per phase. `.max()` limits and `bodyLimit` became `.scratch/api-hardening/`, a cutover gate.

## 2026-11-15: Supabase freeze dump

- Took the freeze dump of `public` from Supabase after Railway stopped (no writes since 2026-11-13, so the data is frozen).
- Verified with a test restore into an empty PostgreSQL 17.11 and per-table row counts that match Supabase. The counts are in ticket VM-01 (`.scratch/vps-migration/issues/01-freeze-dump-supabase.md`).
- Encrypted with the existing `age` key used by the daily backup; plaintext deleted. Two encrypted copies are kept outside the repo.

## 2026-11-16: Compose stack tested on the laptop (VM-04)

- Added `deploy/`: `compose.yaml` (`db`, `api`, `cloudflared`, `migrate` under profile `ops`, internal network `10.89.10.0/24`, no published ports), `.env.example`, `sql/bootstrap-roles.sql` and an Indonesian README for release, rollback and laptop testing.
- Tested by hand on the laptop with `postgres:17.11-bookworm` and a locally built API image: the freeze dump restored as `waregos_owner` with only the expected `schema "public" already exists` error, row counts match Supabase, `migrate` reports no pending migrations, the API is healthy, and `waregos_app` / `waregos_backup` cannot do more than their role allows. Details in ticket VM-04.
- Why the README uses `docker compose cp` + `psql -f`: piping stdin into a PowerShell function hangs.
- Image tags for Postgres and `cloudflared` live in `.env`, not in the repo. Because CI cannot read `.env`, the single source for the Postgres tag of the backup image is left to VM-05.

## 2026-11-17: API hardening merged, image workflow, backup job

- VM-03: `.github/workflows/images.yml` builds the API image on push to `main` and pushes it to GHCR, tagged with the full commit SHA; actions pinned by SHA. The first run (merge of PR #13, `d7da86a`) passed.
- VM-02 and `.scratch/api-hardening/` 01–03, merged in PR #12:
  - `trustProxy` now comes only from `TRUST_PROXY_CIDRS`; the Railway CIDR list is gone and production refuses to start without it. An `app.inject` test proves `request.ip` is the right-most untrusted `X-Forwarded-For` entry (ADR 0008 proof 1); the fallback to `CF-Connecting-IP` is not needed.
  - Login limits (username 50, password 72 instead of 128) and a limit of 200 `items` for checkout, purchases and manual debts, with Indonesian messages; the POS and purchase form stop at the same limit.
  - `bodyLimit` 64 KiB. Oversized bodies used to fall through to a 500; they now get 413 `PAYLOAD_TOO_LARGE`.
  - Dependabot: of 33 critical/high alerts only `zod` and `deepmerge-ts` reach the API runtime, and both need a major upgrade. Why that is acceptable for now is in ticket 03; the rest belongs to `chore/deps`.
- VM-05 (not closed yet): backup image, script, `backup` service and systemd timer. The Postgres tag for the backup image comes from the file `deploy/postgres-tag` rather than a GitHub variable, so it has history and builds can be repeated; `.env` on the VPS stays hand-edited so minor Postgres upgrades stay deliberate. Tested on the laptop with rclone's local backend and a fake healthchecks server: success, wrong password, empty config, missing tmpfs and failed upload all behave as expected, and the dump restores. The run against the real R2 test bucket waits for VM-09.


## 2026-11-20: G1 usability test passed, follow-up tickets

- G1 (POS test with Ibu on 2026-11-15; laptop, dummy data, accessed from a phone) **passed**.
- Findings became tickets in `.scratch/g1-usability/issues/`:
  - G1-01 (`ready-for-agent`): saving a new product took 3–5 s. Measure first on a local production build; under 1 s means it was a dev-mode artefact, otherwise diagnose.
  - G1-02 (`needs-triage`): scan barcodes with the phone camera in POS. Blocked by HTTPS on `app.waregos.com` (camera access needs a secure context).
  - G1-03 (`needs-triage`): a friendlier theme for cashiers (easy on the eyes, not old-fashioned). Needs grilling and a prototype.
  - G1-04 (`needs-triage`): show the shop name "Toko Rabay Orange" and a logo in the cashier UI on phones. The mobile header already shows both in small type; check how it looks on the phone first.
  - G1-05 (`needs-triage`): friendlier create/edit/delete flows. Needs grilling on flow and persona (admin vs cashier).
- Not a ticket: manual QRIS payment must be tested during the parallel run.

## 2026-11-24: VM-05 and VM-09 closed

- VM-05 (backup job) closed. The run against the real R2 test bucket passed (43,788-byte file, 109 TOC lines, healthchecks ping). rclone 1.60.1 always failed its first attempt on R2: after a successful PUT, R2 returns `X-Amz-Version-Id`, and rclone's follow-up `HEAD ?versionId=...` gets 501 NotImplemented. Fixed with `RCLONE_CONFIG_R2_NO_HEAD=true` (PR #17); `backup.sh` still checks the uploaded size with `rclone lsf`.
- VM-09 (cloud accounts) closed:
  - GHCR packages `waregos-api` and `waregos-backup` are public; the VPS pulls them without logging in.
  - R2 production bucket with a 30-day bucket lock and a 35-day lifecycle rule. A delete with the VPS token is refused (409), the laptop token can only read.
  - healthchecks.io checks `waregos-backup` and `waregos-disk`. Notifications are email only; Telegram was dropped.
  - Remotely-managed tunnel "waregos" with route `api.waregos.com`, inactive until VM-10.
  - Deviation: the `age` private key has a second copy on the laptop's local disk, but no offline copy (paper or USB). Raditya's decision.
- VM-08 and VM-10 are no longer blocked by VM-09.

## 2026-11-25: Restore drill (passed)

- Backup: `waregos-20261124-110346Z.dump.age` (43,788 bytes, 18 hours old when pulled; expected for the test bucket). R2 **test** bucket with the production `age` key. Script: download OK, second run reported "Sudah ada" (already present).
- Images: API and backup `332f2f6`, Postgres `17.11-bookworm`.
- Restore as `waregos_owner`: 109 TOC lines, one expected error (`schema "public" already exists`), `pg_restore` exit 1. The private key is proven to match.
- `prisma migrate status`: 14 migrations, up to date.
- Row counts: 14 tables, identical to the Supabase freeze dump: `users` 1, `categories` 9, `units` 7, `products` 18, `activity_logs` 77, `_prisma_migrations` 14.
- Admin login through the API: OK, `/api/auth/me` 200. `down -v` left nothing behind.
- Total time: about 18 minutes. Notes (runbook fixed for 1–3):
  1. `git switch main` in step 0 does not apply while the drill code is not on `main`; use the branch that contains the drill code.
  2. The laptop has no `dc` alias; take the local stack down with `docker compose -p waregos down`.
  3. The R2 secret and admin password are now read with `Read-Host -AsSecureString` so they do not show on screen.
  4. Docker cannot reliably mount the key file from the Google Drive drive; use a copy of the key on local disk.

## 2026-11-30: Local rehearsal (VM-08, passed)

- Raditya ran `deploy/compose.yaml` on the laptop with the API and backup images built from `main` (`f8002b6`), pulled from GHCR.
- Restore of the freeze dump: one expected error. `migrate`: 14 found, no pending. API healthy; admin login from the local web OK (18 products).
- Backup to the R2 test bucket: `waregos-20261130-083617Z.dump.age` (43,864 bytes, 109 TOC lines), test check green.
- `deploy/README.md` fixed for what differed: images from GHCR by default, a laptop-only port override kept outside the repo, login needs the freeze dump (no seed), and `dc down -v` to clean up. Run `\password` one per paste: pasting several lines makes the next line the password, and it only shows up later as `P1000` in `migrate`.
- Next: VM-10 (VPS stack up, infra chat), then VM-10b.

## 2026-11-30: Host disk check (VM-07, done)

- `deploy/systemd/waregos-diskcheck.sh` with a `.service` and a daily `.timer` (`Persistent=true`) checks `/` and the Docker data root. Above 80% it pings `${HC_DISK_URL}/fail` with the numbers in the body, otherwise it pings success. Memory and swap checks are out of scope.
- Tested locally against a stub healthchecks server: `DISK_THRESHOLD=99` pings success (exit 0), `DISK_THRESHOLD=1` pings `/fail` with the usage in the body (exit 1). Two filesystems are both reported, two paths on one filesystem are checked once, a missing path is skipped. An empty `HC_DISK_URL`, a non-numeric threshold or an unreachable healthchecks server exits non-zero. shellcheck is clean.
- The ping URL lives in `/srv/waregos/diskcheck.env`, not in the Compose `.env`, because the systemd `EnvironmentFile` format differs.
- The service runs as a `DynamicUser` without the docker group, so the Docker data root comes from `DISK_PATHS` (default `/ /var/lib/docker`), not from `docker info`.
- Left for the VPS (VM-10/VM-13): install the units, first green run, and one alarm test with `DISK_THRESHOLD=1`.

## 2026-12-02: new host, December plan

- **Biznet NEO Lite MS 4.2 is not renewed.** The renewal price went up and the term ends 2026-12-09. TahuHak will not use the Waregos server, so the 4 GB size (chosen for two projects) is no longer needed. Only hardening had been done there; no Waregos data was on it.
- **Production moves to Nevacloud Nevalite 1GB** (Jakarta, Rp48.000/month Pay as You Go, 1 vCPU, 1 GB RAM, 20 GB NVMe, Ubuntu 24.04 LTS), bought today with SSH key-only login. Reason: cost. It stays on 24.04 (no upgrade to 26.04). Swap 2 GB during hardening. ADR 0005 revised; ADR 0006 memory limits lowered to targets (`db` 384 MB, `api` 256 MB, `cloudflared` 64 MB), to be verified with `docker stats` in VM-10. If memory sits above 70%, upgrade to Nevalite 2GB rather than squeezing limits.
- **Rejected:** a PC at home (no machine), Render/Neon for the shop (cold starts at the POS), Oracle Always Free (limits cut before, capacity uncertain), provider panels such as Coolify/aaPanel (RAM and public ports), provider automatic snapshots (backups already go to R2; +20% cost forever).
- **Demo** on Render free + Neon free with dummy data, fully separate from the shop, after cutover. Cold starts are fine there.
- Subdomains unchanged: `app.`, `api.`, root/`www.` (product website), `demo.`.
- **Scope:** QRIS (manual and Midtrans) leaves v1. Box/pcs packaging and tiered pricing come into v1 (grilling first). Rule: MAJOR items (security, system flow, CRUD) before go-live, MINOR may wait until January. When something slips the dates move; backups, the alarm and the restore drill are never cut. If packaging slips, tiered pricing moves to January; feature freeze stays on 24 Dec.
- **Sales:** product website on `waregos.com`, Fastwork/Fiverr listing at the start of January, first client only after the parallel run passes (about 12 Jan).
- Plan: daily schedule in `docs/roadmap.md` (cutover 11 Dec, freeze 24 Dec, parallel run from 29 Dec). VM tickets updated for the 1 GB host (memory baseline and disk check in VM-10; VM-13 is backups + alarm, then the production drill; VM-15 to January). New tickets in `.scratch/v1-polish/`, `.scratch/kemasan-harga/`, `.scratch/jualan/` and `.scratch/ci-readiness/` 02.

## 2026-12-07: Nevalite server hardening (D2, done)

- Raditya hardened the Nevalite server. All checks passed again after a reboot.
- SSH: key-only login for a non-root user; root login and password login are off.
- Firewall: UFW denies all incoming traffic except SSH. fail2ban runs the `sshd` jail.
- `unattended-upgrades` is on. Swap 2 GB with `vm.swappiness=10`.
- Docker 29.10.1 and Compose v5.8.1 from Docker's official apt repository. `/etc/docker/daemon.json`: `local` log driver and `live-restore`.
- **Decision: hardening split into D2a/b/c**, done and checked as separate steps.
- Reason: each part has its own checks and can be rolled back, and the SSH/UFW lockout risk is isolated in D2a with a root session kept open.
- **Decision: sshd rules live in a drop-in** (`/etc/ssh/sshd_config.d/10-hardening.conf`), not in edits to `sshd_config` itself. The package's `sshd_config` stays untouched, so upgrades do not ask about a modified file, and every hardening rule sits in one file.
- Next: VM-10a (stack ready to pull), then VM-10.

## 2026-12-07: Stack up on the VPS (VM-10a, VM-10, done)

- VM-10a: the 1 GB memory limits reached `main` in PR #29, and the `images` workflow built the API and backup images.
- VM-10: Raditya brought up `db` on the VPS and bootstrapped the three roles. No migrate was run; the data arrives with its own `_prisma_migrations` in VM-11.
- ADR 0008 checks passed: no published ports, nothing listening on 3001 or 5432, and only `waregos-db-1` on `waregos_internal`.
- Memory baseline with only `db` running: `db` 64.75 MiB of 384 MiB, host about 50% used, swap almost empty. Measure again after VM-12, once `api` and `cloudflared` run.
- **Decision: image tag = latest green `main` SHA (712a981), not eb72a67.**
- Reason: the ticket says to use the latest `main` commit with a green `images` workflow, and the API code and dependencies in the image are the same as in eb72a67 because PR #30 only changed docs and the web dev script.
- **Decision: role passwords set from `.env` via psql stdin**, not with an interactive `\password`.
- Reason: the passwords are never shown or pasted, so the multi-paste trap described in `deploy/README.md` cannot happen.
- **Finding: `/srv/waregos` must be 0755.** The disk check service runs as a `DynamicUser` and could not read its script in `repo/` while the directory was 0750. The secrets stay protected because `.env` and `diskcheck.env` are each 0600. Noted in `deploy/README.md`.
- Next: VM-10b (dummy rehearsal on the VPS).

## 2026-12-08: Dummy rehearsal on the VPS (VM-10b, done)

- A throwaway database, `waregos_rehearsal`, ran inside the same `db` container and held one year of `TEST` dummy data from `scripts/rehearsal-dummy-data.sql` (126 MB database).
- **Decision: throwaway database, not a second Postgres.**
- Reason: a second `db` needs its own ~384 MB on a 1 GB host, and only one stack can hold the `10.89.10.0/24` network.
- **Decision: dummy SQL, not `seed.ts`.**
- Reason: seed never runs on the VPS, and the dev seed is too small to test the backup limits.
- Backup to the test bucket: 16,104,492 bytes, 109 TOC lines. The laptop restore drill passed: one expected restore error, 14 migrations up to date, identical row counts on all 14 tables, and a working dummy admin login.
- **Finding: the backup peaked at about 100 MiB of 128 MiB**, because the plaintext dump and its encrypted copy share the tmpfs. Real dumps are about 44 KB today. Raise the limit once the production dump passes 10 MB (noted in `deploy/README.md`).
- Host during the backup: about 591 of 961 MiB used, swap went from 32 to 44 MiB, no heavy swapping. `db` peaked at 231 of 384 MiB.
- Cleanup: the throwaway database was dropped, `waregos` still has 0 tables, and nothing is left on the server.
- Next: VM-11 (restore the freeze dump).

## 2026-12-09: Freeze dump restored on the VPS (VM-11, done)

- The freeze dump from VM-01 (43,778 bytes encrypted, SHA256 matching ticket 01) was restored into the empty `waregos` database as `waregos_owner`: 109 TOC lines, exactly one expected error (`schema "public" already exists`), 4 seconds.
- **Decision: decrypt inside the `backup` container on the VPS, not on the laptop.**
- Reason: the private `age` key goes over stdin into the container's tmpfs, and the plaintext dump stays in the same tmpfs, so neither the key nor the plaintext touches a disk. The backup image already has `age` and `pg_restore` at the server's Postgres version.
- `prisma migrate status`: 14 migrations, up to date. Row counts match ticket 01 (users 1, categories 9, units 7, products 18, activity_logs 77, `_prisma_migrations` 14; the other 8 tables are empty).
- `waregos_app` and `waregos_backup` read all 14 tables with identical counts and no manual grants, because the default privileges from the bootstrap already cover them. `waregos_app` has no TRUNCATE, and `waregos_backup` cannot write.
- Backup of the real data to the test bucket: 43,788 bytes, exit 0. `backup` peaked at about 60 MiB of 128 MiB.
- **Finding: about 60 MiB is the fixed cost of the backup job** (the processes, not the data). VM-10b fits the same model: 60 MiB plus twice the dump size. The 10 MB rule in `deploy/README.md` stays.
- Host: swap was already 156 MiB before the run and did not grow. Measure again after VM-12.
- The encrypted freeze dump was removed from the VPS.
- Next: VM-12 (API live).

## 2026-12-11: API live on `api.waregos.com` (VM-12, done)

- `api` and `cloudflared` started on the VPS with the same image as VM-10 (`712a981`) and `cloudflared` 2026.12.0. The tunnel registered 4 connections, `/health` returns 200 through Cloudflare, and the VM-11 data is intact.
- ADR 0008 invariant verified: no published ports, no DNAT rules in Docker's chain, nothing listening on 3001 or 5432, only the three running Waregos containers on the internal network. From outside, only port 22 answers.
- **Decision: ADR 0008 proof 2 through the audit log, not a temporary logging image from a branch.**
- Reason: production keeps running an image built from `main`, and the `request.ip` under test is the same value the rate limit and the audit log use. A login sent with a spoofed `X-Forwarded-For: 6.6.6.6` was recorded with the laptop's real IP. The raw header was not inspected.
- Proof 3: six logins with different spoofed `X-Forwarded-For` values, attempts 1–5 got 401 and attempt 6 got 429.
- `scripts/uji-api-produksi.ps1` replaces the old `security-suite.ps1`, which was never in the repo. Run from the laptop: 22/22 passed (health, security headers, CORS, 401/413/404, port scan, rate limit, admin login, product list).
- UptimeRobot monitors `/health` every 5 minutes. Alarm tested: with `api` stopped, the DOWN email arrived, and the UP email arrived after the restart.
- Memory with the full stack idle: `cloudflared` 15.77 of 64 MiB, `api` 37.23 of 256 MiB, `db` 30.73 of 384 MiB. Host 479 of 961 MiB used, against 478 in the ticket 10 baseline (`db` only); swap 168 MiB, against 156 after VM-11. Host at 49%, under the 70% upgrade rule.
- The production admin password had been forgotten, so it was reset on the VPS (new bcrypt hash, `token_version` raised) before the login test. Supabase was not touched.
- Next: VM-13 (backups live and alarm proven).

## 2026-12-14: Restore drill from production R2 (VM-13 part 2, passed)

- This is the cutover gate. Raditya ran the drill on the laptop with a wizard: 9/9 checks passed in about 10 minutes.
- Backup: `waregos-20261213-231803Z.dump.age` (43,907 bytes, the first scheduled run of the VPS timer, 6.4 hours old when pulled), taken from the R2 **production** bucket with the read-only laptop token. The next scheduled object (`waregos-20261214-052934Z`) was 0.2 hours old, so the timer was running.
- Images: API and backup `712a981`, Postgres `17.11-bookworm`.
- Restore as `waregos_owner`: 109 TOC lines, exactly one expected error (`schema "public" already exists`), `pg_restore` exit 1.
- `prisma migrate status`: 14 migrations, up to date.
- Row counts: 14 tables, identical to the VPS (counted at 05:31:52Z): `users` 1, `categories` 9, `units` 7, `products` 18, `activity_logs` 80, `_prisma_migrations` 14, every transaction table 0.
- Admin login through the API: OK, `/api/auth/me` 200. `down -v` left nothing behind.
- Notes:
  1. The wizard hit a Windows PowerShell 5.1 bug (double quotes inside docker arguments were cut). It was a wizard bug, not a runbook bug.
  2. The VPS shell has no `dc` alias, so the VPS comparison line in `docs/restore-drill.md` step 5 now uses the full `docker compose` command.
  3. The first attempt mistyped the production bucket name (403) and was corrected.

## 2026-12-15: Production backups live, alarm proven (VM-13 part 1, done)

- Install session on 2026-12-13, 20:56–20:59Z (Mon 14 Dec, 03:56–03:59 WIB): 11/11 checks passed. The VPS image stays at `712a981`.
- The production credentials (VPS R2 token with Object Read & Write on the production bucket only, the bucket, and the `waregos-backup` ping URL) went into the VPS `.env` (0600). VM-10b and VM-11 had only used the test bucket, held in memory.
- `waregos-backup.service` and `.timer` were installed from the repo unchanged.
- Manual run through `systemctl start`: `waregos-20261213-205757Z.dump.age`, 43,907 bytes, 109 TOC lines, 6 seconds. The object showed up in R2 and the `waregos-backup` check turned green.
- Incident: the first attempt failed at the R2 upload with 403, because the access key typed in did not belong to the VPS token. Retyping the VPS token's key fixed it. That failed run also sent `/fail`, so a DOWN email went out.
- Alarm test at 20:58:21Z: one `docker compose run` with a wrong `PGPASSWORD` (only for that run; `.env` was not changed) failed at the database connection step (exit 2), and the DOWN email arrived. A recovery run through `systemctl` at 20:58:54Z succeeded, and the UP email arrived.
- **Decision: test the alarm before turning on the timer.**
- Reason: the deliberate failure must not interrupt the consecutive scheduled runs the ticket counts. The timer was enabled after the alarm test (Mon 14 Dec, 03:59 WIB). The test is now in `deploy/README.md` (run it before the timer is on, or between two slots).
- Check session on 2026-12-15 at 09:48Z: 8/8 passed. 6 consecutive scheduled runs succeeded with 0 failures (06:18, 12:29 and 18:20 WIB on 14 Dec; 00:23, 06:01 and 12:18 WIB on 15 Dec), each 1–29 minutes after its 00/06/12/18 slot, 338–376 minutes apart. Every `.age` was 43,907 bytes and all six objects are in R2.
- healthchecks.io: `waregos-backup` and `waregos-disk` green, disk at 35%.
- Memory: `api` 88 of 256 MiB, `db` 33 of 384, `cloudflared` 20 of 64. Host 469 of 961 MiB (49%), swap 223 MiB (208 at install). Under the 70% upgrade rule.
- Stage 5 is done. Next: VM-14 (cutover).

## 2026-12-15: Cutover to app.waregos.com (VM-14, done)

- Cutover session on 2026-12-15, 11:23–11:48Z (18:23–18:48 WIB): 23/23 checks passed.
- The VPS stays at image `712a981` (API and backup). `CORS_ORIGINS` has been `https://app.waregos.com,https://waregos.pages.dev` since VM-12, so the API was not recreated. Preflight: both origins allowed, a foreign origin rejected.
- ADR 0008 re-checked right before the cutover: `docker compose config` has no `ports`, no container port is published to the host, the only public listener is SSH on 22, nothing listens on 3001 or 5432, and the internal network holds only `db`, `api` and `cloudflared`.
- **Decision: no new dump from Supabase.**
- Reason: the Supabase data has been frozen since 13 Nov and the freeze dump is already restored on the VPS (VM-11). A second dump would hold the same data.
- **Decision: the fallback point is a manual backup taken right before the cutover, not the old web.**
- Reason: Railway is already gone, so pointing the web back at the old API is not an option. The manual backup `waregos-20261215-112341Z.dump.age` (43,907 bytes) went to the R2 production bucket before the web was switched.
- Cloudflare Pages: the Production env has `NEXT_PUBLIC_API_URL=https://api.waregos.com/api` (Preview left empty on purpose). The custom domain `app.waregos.com` is active (certificate valid until 13 Feb 2027). Automatic production deployments for `main` are **on**.
- **Decision: the first production deploy went through a temporary deploy hook.**
- Reason: "Retry deployment" on an old deployment rebuilds that old commit, not the current `main`. A deploy hook built `main` at `2210cf6`; the hook was deleted right after use.
- The bundles on `app.waregos.com` and `waregos.pages.dev` contain `https://api.waregos.com/api` and no `railway.app`. `/login/` returns 200 with the security headers.
- Smoke test on `app.waregos.com`: admin login, dashboard, products and reports. A cashier account was created. Test product `TEST Cutover` (sell price 1,000), purchase `PRC-20261215-8964C0D4` (1 × 800), CASH sale `TRX-20261215-81D00E51` (Rp1,000) at 18:41 WIB; stock went 0 → 1 → 0. The product was then deactivated (the delete icon is a soft delete, `is_active=false`; the UI has no active toggle).
- The cashier sees no buy price, unit cost or per-product profit. Daily profit on the dashboard is still visible (open decision in `CLAUDE.md`).
- Admin login through `waregos.pages.dev` works. The audit log has the admin and cashier LOGIN rows with public IPs. The console shows no red errors, only CSP Report-Only warnings (`connect-src` still lists Railway; fixed in `.scratch/v1-polish/` 04).
- UptimeRobot: a new monitor for `https://app.waregos.com/login/` (every 5 minutes) is Up. The API monitor stays.
- Memory after the cutover: host 488 of 961 MiB, `api` 85 of 256, `db` 45 of 384, `cloudflared` 24 of 64, swap 7 MiB, disk 35%.
- Note: the first purchase save took about 6 seconds. Compare with the G1-01 measurement.
- **Decision (Raditya, 15 Dec): the test data does not stay.**
- Reason: reports, the stock ledger and dead stock should start clean at the opening stock. The rows are deleted once with manual SQL before the opening stock on 27–28 Dec (`.scratch/vps-migration/issues/16-hapus-data-uji-cutover.md`). This is a recorded exception to the immutable purchase rule: the rows are test data, not store transactions. `activity_logs` are kept.
- Check session on 2026-12-15 at 21:54Z (16 Dec, 04:54 WIB): 2/2 passed. The first scheduled run after the test sale (00:00 WIB slot on 16 Dec) succeeded at 00:20 WIB; `waregos-20261215-172056Z.dump.age` (45,435 bytes, up from 43,907 because of the test data) is in the R2 production bucket. Memory: host 516 of 961 MiB, `api` 105 of 256, swap 11 MiB, disk 35%.
- Stage 6 is done. Production is now the web on `app.waregos.com` (Pages, auto-deploy on) and the API plus Postgres on the VPS. Railway and Supabase are no longer used and are retired in VM-15. Next: ticket 16 before the opening stock.
- 2026-12-21 (09:42 WIB): ticket 16 done. A wizard on the server first checked that production held no transactions, purchases, stock movements or debt besides the test data, took a manual backup (`waregos-20261221-024248Z.dump.age`, 45,435 bytes, in R2), ran the ticket SQL once with `ROLLBACK` as a dry run, then with `COMMIT`. Row counts: products 19 → 18, transactions, purchases and stock movements 0, `activity_logs` unchanged at 91. Running the SQL again aborts. The admin dashboard for 15 Dec is empty. Production starts the opening stock clean.

## 2026-12-21: Slow product save measured (G1-01, closed)

- Local production build (API built with `tsup`, `NODE_ENV=production`, Postgres on localhost), 5 saves each: `POST /api/products` 10–18 ms, `POST /api/purchases` with one item 17–33 ms.
- Production (`app.waregos.com`, admin on a laptop browser), 5 real products: 356, 228, 290, 197 and 477 ms, measured in the browser. The dialog closes as soon as the one POST returns.
- **Decision: G1-01 is closed as a dev-mode artefact.**
- Reason: the 3–5 s in the 15 Nov test came from `next dev` + `tsx watch` compiling on demand. Every production save is under the 1 s threshold, so no fix is needed and the 11 Jan slot is free.
- Note: the 6 s first purchase save at the cutover (15 Dec) has not been reproduced, since there is no real purchase yet. Glance at it during the opening stock on 27–28 Dec; if it is slow again, open a new ticket.

## 2026-12-21: Packaging grilling (D16, ADR 0009)

- Grilling of `.scratch/kemasan-harga/` 01 with Raditya, 4 days after the 17 Dec slot. Result: ADR 0009 (accepted), tickets 03–16.
- Code facts found first: a sale rejected the same product twice, the POS sends the sell price and the API trusted it, `price_history` holds only cost corrections, the POS has no exact-barcode scan, a stock adjustment IN leaves the moving-average cost alone, and `UPDATE_PRODUCT` logged no prices.
- **Decision: stock stays one integer in the base unit; packages are multipliers with their own price, barcode and buy/sell flags, and no stock.**
- Reason: ADR 0001 (moving average) and ADR 0003 (expiry layers) keep working on `quantity`, and the 18 products need no data migration before the opening stock.
- **Decision: the server sets the sell price; purchase and sale lines keep the price per package and a package snapshot.**
- Reason: dividing package prices into base units is often not whole and would make report totals differ from the cash drawer and the supplier's note.
- **Decision: `price_history` stays cost-only for now.** Sell-price changes go to the audit log with old and new price; a COST/SELL history is backlog (ticket 15).
- **Decision: until packages are live, goods sold per box use an interim box product**, and opening a box is two stock adjustments. Reason: the POS cannot edit a line price, and everything must stay in the system. Accepted risk: those adjustments do not change cost, so loose items from opened boxes carry the pcs cost.
- Tiered pricing moved to January under the roadmap scope rule. Packaging build dates went to the PM as a proposal (roadmap).

## 2026-12-22: Packages before 1 January, interim box products dropped

- **Decision: no interim box products.** Raditya rejected ticket 13; ADR 0009 decision 12 is withdrawn. Reason: packages are built now instead of in January, so a stopgap would only add stock to move later.
- **Decision (PM): exception to the 24 Dec feature freeze for packages**, which must be live before 1 January 2027.

## 2026-12-23: Packages API released (ticket 14 step 1)

- Release on 2026-12-23, 06:35–06:41Z. Production API `712a981` → `9e9c7e1` (PR #51 and #54, `.scratch/kemasan-harga/` 03–07). Purchase per package (06) went out in the same release, so no second API release is needed.
- Backups: `waregos-20261223-063549Z.dump.age` before and `waregos-20261223-063854Z.dump.age` after.
- Migration `20261222085838_add_product_packages` applied on `db:5432`; 15 migrations in total. Row counts did not change: 23 products, 0 transactions, 0 purchases, 0 stock movements.
- From outside: `/health` 200, the package routes return 401 without a token. The old web was checked by hand as admin and cashier. Memory: `api` 49 of 256 MiB.
- **Decision: the size of a package is fixed once it is created** (ADR 0009 decision 2). A new size means deleting the package and creating a new one, which may reuse the barcode.
- Reason: a sale only detects a changed price. If a box in the cart went from 5 to 6 pcs at the same price, the sale would silently deduct 6. With a fixed size, the old package is inactive and the sale is rejected.
- **Decision: no test sale in production.** The first real sale after the opening stock is the check, and the web merge does not wait for it.
- **Lesson: the documented release order was wrong.** It put `migrate` before the tag change, but the migrations are inside the API image, so with the old tag `migrate` runs the old image and does not see the new migration. The right order is backup, `git fetch` + checkout the SHA, change `API_IMAGE_TAG`, `dc pull`, `migrate`, `dc up -d`. Fixed in `deploy/README.md`, ADR 0006, `docs/architecture.md`, `docs/roadmap.md` and ticket 14.
- Next: web 08, 10, 11, then 09. Dates from the PM.

## 2026-12-23: QRIS removed from the POS and rejected by the API (v1-polish 02)

- **Decision (22 Dec): the API changes too, and the QRIS row leaves the daily closing.** This replaces the first version of the ticket, which left the API alone and hid the row only when it was 0.
- Reason: QRIS is out of v1 (2 Dec). With the button gone but the API still accepting `QRIS`, a client could still record such a sale. Production has no transactions yet, so no QRIS history is hidden.
- `POST /api/transactions` accepts only `CASH` and `DEBT`; `QRIS` and `TRANSFER` get 400 "Metode pembayaran tidak valid". The POS offers only Tunai and Hutang.
- The Prisma enum, the migrations and `reports.service.ts` are unchanged. An old QRIS sale would still count in the revenue on the closing page, but has no row in the payment breakdown.
- Merged in PR #57 and released the same day (entry below).

## 2026-12-23: Endless reload on the closing and audit pages (fixed)

- Found while testing the QRIS change locally: `closing/page.tsx` and `audit/page.tsx` had a `useEffect` without a dependency list, so every render fetched again. The closing page made thousands of requests and showed little more than the spinner. The code had been on `main` since 2026-10-30.
- Fix (PR #56): closing loads once per selected date; audit loads the action list once and the logs whenever a filter changes. The audit Reset button used to refetch with the old filters; it now uses the cleared ones.
- Web only, deployed by the merge. Raditya checked both pages on `app.waregos.com`.

## 2026-12-23: API without QRIS released

- Production API `9e9c7e1` → `10e2de2`; the new container started at 07:27:16Z. No migration in this release, so `migrate` was not run.
- Backup before the release: `waregos-20261223-072528Z.dump.age` (50,197 bytes, 117 TOC lines).
- `/health` from outside: status ok, database connected. Login, products and closing were checked by hand on the web. The 400 for `QRIS` was tested locally, not against production.

## 2026-12-26: User guides, English documentation, closed tickets removed

- Added `USER_GUIDE.md` (cashier and admin) and `EMERGENCY_GUIDE.md` (outage procedure and paper sales form) in the root. The labels and flows were checked against the web and API source, not in a running app.
- The READMEs, `SECURITY.md`, `deploy/README.md` and `docs/restore-drill.md` are now in English. Commands are unchanged. Open tickets, code comments and the interface stay in Indonesian.
- Deleted the closed tickets, both feature specs and `railway.json`. Kept `.scratch/api-hardening/issues/03-dependabot-triage.md`, because the open `chore/deps` ticket uses it as its source. `db-backup.yml` stays until VM-15.
- Limits found while writing the guides: the web has no way to cancel a sale (API only), **Tutup Buku** on the closing page saves nothing, the expected cash leaves out debt repayments, and the last transaction on the closing page is labelled WIB although the shop uses WITA.

## 2026-12-26: Content-Security-Policy enforced

- `apps/web/public/_headers` now sends `Content-Security-Policy` instead of the Report-Only header, and `connect-src` points to `https://api.waregos.com` instead of Railway (PR #64, `main` at `ff2114f`, live 20:58 WITA).
- Cloudflare Web Analytics was injecting `static.cloudflareinsights.com/beacon.min.js` into the production pages, which breaks `script-src`. It never shows up in a local build. Raditya disabled it for `waregos.com`; to turn it back on, allow that origin in `script-src` first.
- Tested locally with the enforced header as admin and cashier. In production the header was checked on every page, and the console was clean on login and the dashboard.
- Rollback: revert `dfe343c` only. The header goes back to Report-Only with the correct API origin.

## 2026-12-27: API with Zod 4 released (D15)

- Production API `10e2de2` → `10a7adf` (PR #66 and #67); the new container started at about 07:35Z. No migration in this release, so `migrate` was not run.
- Released before the opening stock on 27–28 Dec, not after the parallel run on 12 Jan as first planned, so the API does not change while stock is being entered.
- Backup before the release: `waregos-20261227-073238Z.dump.age` (50,573 bytes, 117 TOC lines).
- Tested first on the laptop against Postgres on localhost: 60 API checks (products, packages, opening stock, purchases, sales, debt, cancellation, stock and cost corrections, users, reports) and the product edit form in the browser. Saving only a price, or leaving the minimum stock field empty, keeps the stored `minStock` and `expiryAlertDays`.
- `/health` from outside: status ok, database connected. Raditya checked by hand on the web that saving a product unchanged keeps both values, and that the cashier sees no cost price.
- Rollback: `API_IMAGE_TAG` back to `10e2de2`; no restore needed.

## 2026-12-28: Debt repayments in the closing cash and saved Tutup Buku released

- Production API `10a7adf` → `6bf70e1` (PR #76); the new container started at about 09:18Z. Migration `20261228120000_add_daily_closings` applied (one new table, existing tables unchanged). The web followed (PR #77, `main` at `c1f78d9`).
- Expected cash is now cash sales plus debt repayments (ADR 0010). **Tutup Buku** saves the count to the append-only table `daily_closings` and does not lock the day (ADR 0011, v1-polish 08).
- Found in review and fixed before the release: a closing page left open past midnight WITA now asks which date was counted instead of saving to the old one, and the date limit on Closing, Daftar Nota, Laporan and Audit Log no longer sticks to the build date.
- Backup before the release: `waregos-20261228-091327Z.dump.age`, present in R2.
- Raditya checked in production: `/health` ok, `GET /reports/closing` returns `debtPayments` and `closings`, and the new Closing page is shown. **Saving a count has not been tried in production yet**; it is part of the final test on 30 Dec.
- Postponed findings are v1-polish 09–13. The most important is 09: a debt repayment sent again after a dropped connection can be recorded twice.
- Rollback: revert the web first, then set `API_IMAGE_TAG` back to `10a7adf`. The new table can stay; no restore needed.

## 2026-12-29: Purchase and opening stock per package released (web 09)

- Web only: PR #79 merged (`main` at `fe865c1`), Cloudflare Pages deploy succeeded at 15:50 WITA. The production API stays at `6bf70e1`; ticket 06 was already released on 23 Dec.
- A purchase or opening stock line can be entered in the base unit or in a package marked "Bisa dibeli", with the price as printed on the supplier note (ADR 0009 decision 8). Purchase details and Riwayat Modal show "2 Dus isi 24 @ Rp 50.000".
- The purchase history now uses the `subtotal` from the API. The old `buyPrice × quantity` would show a box of 24 at 24 times its price, because `quantity` is always in base units.
- Found in review and fixed before the merge: the warning for a price more than 30% off the current cost was skipped at stock 0, and adding a product again could change the number of boxes.
- Checked on localhost through the UI, with the preview compared to the database: 2 boxes of 24 at 50,000 give 48 pcs and a cost of 2,083.33; 1 box plus 5 pcs at 2,500 on top of that give 77 pcs and 2,110.39. The confirmation dialog of Saldo Awal saves nothing when refused and saves once when accepted.
- **Not tried in production yet:** the first real purchase per box is part of ticket 14.
- Known limit, older than this change: on a phone held sideways (844x390) the product list in the form is only about 24 px high (v1-polish 14, after v1.0.0).
- Rollback: revert PR #79; no API change or restore needed. Purchases already saved per package stay correct in the database, but the old web would show their line totals too high.

## 2026-12-29: Server maintenance

- Raditya updated Ubuntu and restarted the production server with a one-off wizard script kept outside the repo. Every check passed.
- Backup before the update: `waregos-20261229-085833Z.dump.age` (53,000 bytes, 122 TOC lines), present in R2.
- 27 packages updated and 6 new kernel packages installed, no updates left: Docker 29.10.1 → 29.10.2, containerd 2.4.2 → 2.4.3, kernel 6.8.0-155 → 6.8.0-163. Local configuration files were kept.
- Restart sent at 09:06Z. `db`, `api` and `cloudflared` came back on their own; the production API image stays at `6bf70e1` and the row counts of all 16 tables are the same as before.
- After the restart: UFW, fail2ban, swap and both timers (backup, disk check) are active, and nothing listens on 3001 or 5432. Host 476 of 961 MiB used, disk 45% (43% before).
- From outside: `/health` ok, `scripts/uji-api-produksi.ps1` all passed, and login on `app.waregos.com` works.
