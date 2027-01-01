# Roadmap

Last updated: 2026-12-29. Owner: Raditya. Update this file when a stage finishes.

## Where we are

- **Cutover done on 2026-12-15 (VM-14).** Production is now the web on `app.waregos.com` (Cloudflare Pages, built from `main`, production auto-deploy **on**) and the API plus Postgres on the Nevalite VPS behind the tunnel at `api.waregos.com`. Railway and Supabase are no longer used; they are retired in VM-15 (January).
- Restock policy (M1) is finished and merged to `main` (`38117c5`, 2026-11-02); production runs it since the cutover.
- **Host changed on 2026-12-02** (ADR 0005, revision 2026-12-02): the Biznet NEO Lite MS 4.2 is not renewed (price went up, term ends 2026-12-09) and TahuHak does not use the Waregos server. Production moves to **Nevacloud Nevalite 1GB** (Jakarta, Rp48.000/month Pay as You Go, Ubuntu 24.04 LTS, 1 vCPU, 1 GB RAM, 20 GB NVMe), bought 2026-12-02 with SSH key-only login. Nothing was running on the Biznet VPS yet beyond hardening, so nothing moves off it.
- Domain `waregos.com` bought 2026-11-11 at Cloudflare Registrar. Subdomains and the no-DNS-to-IP rule are in ADR 0005.
- Railway's credit ended around 2026-11-14 and was not paid. Supabase data was frozen on 2026-11-13; the freeze dump is what the VPS runs on.
- Cutover is gated by working R2 backups and a passed restore drill (stage 5), not by the domain.
- Target (Raditya, 27 Dec): **v1.0.0 live and ready on 30 Dec, in normal use at the shop from 1 January 2027.** Shop data (packages, stock count, opening stock) goes in on 31 Dec, after the system is ready. The parallel run goes from 1 Jan to about 11 Jan. The daily schedule is below.
- Deploy stack, backups and client IP decided 2026-11-13 (ADR 0006, 0007, 0008). Tickets: `.scratch/vps-migration/` and `.scratch/api-hardening/` (cutover gate; closed tickets were deleted on 26 Dec, see `docs/agents/issue-tracker.md`).
- Code PRs are merged to `main` per phase; production only runs images built from `main`.
- Done so far: freeze dump (VM-01, 2026-11-15), Compose stack (VM-04, 2026-11-16), image build workflow (VM-03) and `TRUST_PROXY_CIDRS` (VM-02) plus `.scratch/api-hardening/` 01–03 (2026-11-17, merged to `main` in PR #12 and #13; first image `waregos-api:d7da86a…` built). On 2026-11-24: backup job (VM-05) closed after a run against the real R2 test bucket, cloud accounts (VM-09: R2 production bucket with lock, healthchecks.io checks, tunnel, public GHCR packages) closed, and the last VM-03 check (pull from the VPS without logging in) verified. On 2026-11-25: restore drill script and runbook (VM-06) closed after a drill against the R2 test bucket with the production `age` key passed. On 2026-11-30: local rehearsal of the stack on the laptop (VM-08) passed and closed. On 2026-12-07: hardening of the Nevalite server (D2) done, all checks passed after a reboot; VM-10a finished (PR #29) and VM-10 done on the VPS (`db` healthy, roles bootstrapped, no migrate, memory baseline recorded, disk check timer installed and its alarm tested). On 2026-12-08: VM-10b done. A backup of a throwaway database on the VPS, holding one year of dummy data, was restored on the laptop with identical row counts; the throwaway database was then dropped, and the production database is still empty. The backup peaked at about 100 of 128 MiB. On 2026-12-09: VM-11 done. The freeze dump was restored on the VPS as `waregos_owner` with exactly one expected error, `prisma migrate status` shows 14 migrations up to date, row counts match ticket 01, and `waregos_app` and `waregos_backup` read every table without manual grants. A backup of the real data came to 44 KB and peaked at about 60 of 128 MiB. On 2026-12-11: VM-12 done. The API is live on `api.waregos.com` through the tunnel, ADR 0008 proofs 2 and 3 passed, and UptimeRobot monitors `/health` (alarm tested). The web still talks to Railway until cutover. On 2026-12-14 and 2026-12-15: VM-13 done. Backups of the production database go to the production R2 bucket every 6 hours; the alarm email was proven (DOWN and UP) and 6 consecutive scheduled runs succeeded by 15 Dec. The restore drill from a production R2 object passed on the laptop on 14 Dec (row counts identical to the VPS, 14 migrations up to date, admin login OK), so the cutover gate is open. On 2026-12-15: VM-14 done. `app.waregos.com` is live on Pages with `NEXT_PUBLIC_API_URL=https://api.waregos.com/api`, the first production deploy (`main` at `2210cf6`) went through a temporary deploy hook, admin and cashier flows passed on the new domain (cashier sees no cost data), and UptimeRobot watches `/login/`. The fallback point was a manual backup taken right before the switch. On 2026-12-21: ticket 16 done. The cutover test data (`TEST Cutover`, one purchase, one sale, two stock movements) was deleted with the guarded SQL after a manual backup; production now holds 18 catalog products and no transactions, purchases or stock movements.
- Next action: follow the December schedule below; the next step is the v1.0.0 work of 27–30 Dec, then the opening stock on 31 Dec. Production is clean (ticket 16 done 21 Dec). The packages API was released on 23 Dec and the first packages web tickets (08, 10) went live on 26 Dec (PR #61); web 11 followed the same day (PR #62). The closing cash work (debt repayments counted, Tutup Buku saves the count) went live on 28 Dec (PR #76 and #77). Web 09 went live on 29 Dec (PR #79), so all packages web tickets planned before v1.0.0 are live. The server work of 29 Dec (backup, Ubuntu updates, restart) is done. Next: the 30 Dec session.

## Packaging before 1 January 2027 (PM, 22 Dec)

The PM granted an exception to the 24 Dec freeze: packages (ADR 0009) must be live and usable before 1 January 2027. The interim box products (ticket 13) are cancelled.

- API part 1 (22 Dec): tickets 04 and 03 (**done 22 Dec**, released 23 Dec).
- API part 2 (23 Dec): tickets 05, 07 and 06 (**done and released 23 Dec** at `9e9c7e1`; ticket 14, step 1).
- Web 08 and 10 (**done, merged and live 26 Dec**, PR #61).
- Web 11 (**done, merged and live 26 Dec**, PR #62).
- Web 09 (**done, merged and live 29 Dec**, PR #79): purchase and opening stock per package. The first real purchase per box in production is still to be checked (ticket 14). Ticket 12 moved to January.

## Scope rule (2026-12-02)

- **MAJOR** (security, system flow, CRUD) must be done before go-live. **MINOR** may wait until January.
- When something slips, the **dates** move. Backups, the alarm and the restore drill are never cut.
- If packaging (17–19 Dec) slips, tiered pricing moves to January. **The feature freeze is on the evening of 30 Dec**, together with v1.0.0 (Raditya, 27 Dec; it was 24 Dec, then 31 Dec). (Applied 21 Dec: the packaging grilling ran 4 days late, so tiered pricing is in January.)
- QRIS (manual and Midtrans) is out of v1 scope. Removed from the POS and daily closing, and rejected by the API (`.scratch/v1-polish/` 02), live since 23 Dec (production API at `10e2de2`).

## December schedule (one date = one session)

| Date | Session | Ticket |
|---|---|---|
| 2 Dec | Buy Nevalite 1GB (**done**) + this docs session | ADR 0005 revision |
| 3 Dec | Server hardening (non-root user, key-only SSH, firewall, unattended upgrades, swap 2 GB, Docker) (**done 7 Dec**) | D2 |
| 4 Dec | Stack ready to pull: 1 GB memory limits in `deploy/compose.yaml` (`db` 384 MB with `shared_buffers=96MB`, `api` 256 MB, `cloudflared` 64 MB, `backup` 128 MB; total about 830 MB, final numbers from `docker stats`); make sure the `images.yml` workflow is green on `main` and the latest API image is in GHCR (**done 7 Dec**) | VM-10a |
| 5 Dec | Stack up on the VPS, memory baseline, disk check installed (**done 7 Dec**) | VM-10 |
| 6 Dec | Dummy rehearsal on the VPS (**done 8 Dec**) | VM-10b |
| 7 Dec | Restore the freeze dump (**done 9 Dec**) | VM-11 |
| 10 Dec | API live on `api.waregos.com` (**done 11 Dec**) | VM-12 |
| 11 Dec | Backups live + alarm proven (**done**: alarm 14 Dec, 6 scheduled runs proven 15 Dec) | VM-13 |
| 12 Dec | Restore drill from **production** R2 (**cutover gate**) (**done 14 Dec**) | VM-13 |
| 13 Dec | Cutover (**done 15 Dec**) | VM-14 |
| 14 Dec | Starts with **measuring G1-01 on the production build (about 30 min)** (**done 21 Dec: under 1 s, ticket closed**), then **grilling G1-05 (about 1 h)** before any code, then friendlier CRUD (**moved to 11 Jan**) + hide QRIS from POS (**QRIS done and released 23 Dec**) | G1-01, G1-05, `.scratch/v1-polish/` 02 |
| 15 Dec | CSP headers (`apps/web/public/_headers`): Report-Only, check the console, then enforce (**done and live 26 Dec**, PR #64) | `.scratch/v1-polish/` 04 |
| 16 Dec | `chore/deps` (**done**: merged 26 Dec, API released 27 Dec); step 4 (Next) already done 8 Dec | `.scratch/v1-polish/` 05 |
| 17 Dec | Grilling: packaging (box/pcs) → ADR (**done 21 Dec**: ADR 0009, tickets 03–16) | `.scratch/kemasan-harga/` 01 |
| 18–19 Dec | Build packaging (**moved**: API part 1 on 22 Dec, part 2 on 23 Dec, see the packaging section) | `.scratch/kemasan-harga/` 03–12 |
| 20 Dec | Grilling: tiered pricing → ADR (**moved to January**) | `.scratch/kemasan-harga/` 02 |
| 21 Dec | Build tiered pricing (**moved to January**) | from 02 |
| 22 Dec | Write-off loss report (**moved to 13 Jan**) | `.scratch/v1-polish/` 03 |
| 23 Dec | Web error pages and states (404, 403, API down) (**moved**: API-down part to 30 Dec, the rest to January) | `.scratch/v1-polish/` 01 |
| 24 Dec | Product website (**moved to January**) | `.scratch/jualan/` 01 |
| 25 Dec | Demo on Render + Neon (**moved to January**) | `.scratch/jualan/` 02 |
| 26 Dec | Cashier account for Ibu + user guide (**guides written 26 Dec**: `USER_GUIDE.md`, `EMERGENCY_GUIDE.md`; Raditya trains Ibu in person; production account created; still open: confirm login on Ibu's device, print the emergency guide) | — |
| 27 Dec | Cancel a sale from the web (admin only; the API already supports it) (**done, merged and live 27 Dec**, PR #72) · closing time label WIB → WITA (**done, merged 27 Dec**, PR #74) | `.scratch/v1-polish/` 07 |
| 28 Dec | Cash debt payments counted in the closing cash (**done and live 28 Dec**, ADR 0010) · Tutup Buku saves the cash count (**done and live 28 Dec**, ADR 0011; saving a count in production is still to be tried in the final test on 30 Dec) · API release before the web merge (**done**: production API at `6bf70e1`, PR #76, then web PR #77) | `.scratch/v1-polish/` 08 |
| 29 Dec | Web 09: purchase and opening stock per package (**done, merged and live 29 Dec**, PR #79) · backup, Ubuntu updates, server restart (**done 29 Dec**) | `.scratch/kemasan-harga/` 09 |
| 30 Dec | "Server unreachable" message with retry, POS cart kept (**built 1 Jan**, tested locally, PR open from `feat/web-server-mati`, not merged; not yet tested on a tablet or phone or through Cloudflare) · CSP check in production · final test of all features, including the first saved Tutup Buku in production · **v1.0.0 + FEATURE FREEZE** (v1.0.0 **not released yet**: waits for the test on Mon 4 Jan) | `.scratch/v1-polish/` 01 (part) |
| 31 Dec | Enter packages with Ibu, count physical stock, opening stock (Saldo Awal, per package or base unit); best sellers first | `.scratch/kemasan-harga/` 14 |
| 1 Jan | Normal use of v1.0.0 at the shop; parallel run starts (until about 11 Jan) | — |

### January 2027

- CI (typecheck + build) and branch protection on `main` (`.scratch/ci-readiness/` 02).
- VM-15: retire Railway and Supabase.
- Theme + shop identity (G1-03, G1-04), starting with a grilling (about 1 h). No date yet.
- 11 Jan: friendlier CRUD (G1-05), starting with a grilling (about 1 h). G1-01 was closed on 21 Dec (product save 197–477 ms in production).
- **Before cashiers start recording debt:** idempotency key for debts, repayments, purchases, opening stock and stock adjustments (`.scratch/v1-polish/` 09; migration and API first). Browsers can resend a POST by themselves, so one click can save twice.
- No date yet: the API can reject a repeated payment whose sale was already saved (`.scratch/v1-polish/` 15). The web works around it.
- **Before a second cashier, or before the admin and a cashier take turns on one device:** an old POS tab or page does not notice that the cart was paid or the user changed (`.scratch/v1-polish/` 16). Until then the user guide says: one POS tab, and sign out before someone else takes over.
- No date yet: a 200 reply without a valid invoice must count as "not sure yet" (`.scratch/v1-polish/` 17).
- 13 Jan: write-off loss report (`.scratch/v1-polish/` 03).
- Web error pages, the rest (404, 403), after the parallel run (`.scratch/v1-polish/` 01; the API-down part is done).
- No date yet: purchase form on a phone held sideways (`.scratch/v1-polish/` 14), stock helper text (`.scratch/kemasan-harga/` 12), auto-logout after 15 minutes (`.scratch/v1-polish/` 06), camera barcode scan (G1-02), product website and demo (`.scratch/jualan/` 01, 02).
- `docs/disaster-recovery.md`.
- First-login introduction for new users: 4–5 slides per role, can be skipped and reopened from the sidebar, "seen" flag per account in `localStorage` (no API change). Not ticketed yet.
- Sales listing on Fastwork/Fiverr at the start of January; first client only after the parallel run passes (about 12 Jan).
- Tiered pricing (moved 21 Dec; grilling starts from ADR 0009).

**v1.0.0** is released on 30 Dec once the final test in production passes. **The parallel run passes** (about 11 Jan) when cash and stock differences are small, and the cashier uses the POS without the notebook.

## Stages (reference for ticket `Stage:` lines)

| # | Stage | Dates | Status |
|---|---|---|---|
| A | Catalog entry (paused until cutover) | completed with the stock count, 31 Dec | open (cutover done 15 Dec) |
| B | Try new features on the laptop | any time | open |
| 1 | Buy VPS and domain (domain 2026-11-11; Nevalite 2026-12-02) | 2 Dec | done |
| 2 | Server setup (hardening, Docker, stack, roles) | 3–6 Dec | done (D2 hardening + Docker, VM-10a and VM-10 done 7 Dec; VM-10b done 8 Dec) |
| 3 | Move data (freeze dump done 2026-11-15; restore on the VPS) | 7 Dec | done (freeze dump 15 Nov; restored on the VPS 9 Dec) |
| 4 | API live | 10 Dec | done (VM-12, 11 Dec) |
| 5 | Backups + restore drill (**cutover gate**, ADR 0007) | 11–12 Dec | done (VM-05, 06, 07 done; VM-13 alarm and drill 14 Dec, scheduled runs proven 15 Dec) |
| 6 | Cutover | 13 Dec | done (VM-14, 15 Dec; test data deleted in ticket 16, 21 Dec) |
| 7 | Retire old hosting | January 2027 | open |
| 8 | Go-live prep (features and polish, cashier account, guide, v1.0.0 and freeze 30 Dec) | 14–30 Dec | open |
| 9 | Stock count and opening stock | 31 Dec | open |
| 10 | Normal use + parallel run | 1 Jan – ~11 Jan | open |

## Risks being watched

- **Time.** One session per date in December. When something slips, the dates move; backups, the alarm and the restore drill are never cut.
- ~~**Gap after Railway stops.**~~ **Closed 15 Dec 2026 by the cutover (VM-14).** Pause the API monitor in UptimeRobot so it does not alarm for nothing. Supabase free projects can pause after 7 days without activity; if that happens, restore the project from the Supabase dashboard before taking the dump.
- **Year-end holidays.** Christmas and New Year fall inside stages 9–10; the parallel run may need to be extended.
- **1 GB RAM.** Memory steadily above 70% or regular swap use means upgrading to Nevalite 2GB, not squeezing limits.
- **Cashier adoption.** The cashier has to actually use the POS instead of the notebook; the parallel run is where this shows.

## Server rules (Nevalite 1GB, Waregos only)

- The server runs only Waregos: one Compose folder (`/srv/waregos`), one Postgres, one Cloudflare Tunnel. No provider panel or one-click apps.
- Every container has a memory limit (ADR 0006, values for the 1 GB host).
- Images are built in GitHub Actions, never on the VPS.
- Upgrade rule: memory steadily above 70% or swap used regularly means upgrading to Nevalite 2GB, not squeezing limits.
- No provider snapshots; backups go to R2 (ADR 0007).

## Production rules (after cutover, 2026-12-15)

- Every merge into `main` deploys the production web on `app.waregos.com` right away (Cloudflare Pages auto-deploy is on). Merge only what may go live.
- API releases stay manual: backup, `git fetch` + checkout the SHA, change `API_IMAGE_TAG`, `dc pull`, migrate, `dc up -d` (ADR 0006, `deploy/README.md`). The web on `main` can be ahead of the API in production.
- Until the opening stock (31 Dec), production takes catalog data only. Prefix any test product with `TEST ` and note it so it is deleted (like ticket 16).
- If something wrong lands in production, note what and when. Do not "fix" it with a counter-entry; it is cleaned up with SQL later.
- Backups every 6 hours to R2, the healthchecks.io alarms and UptimeRobot (web and API) stay on.
- Production is the **Nevalite 1GB** server only (ADR 0005, revision 2026-12-02). Nothing else runs on it. Railway and Supabase hold no live data and are retired in VM-15.
- The demo (Render + Neon) uses dummy data only and shares nothing with production.
- No QRIS work in v1. Packaging is v1 scope (ADR 0009); it goes live before 1 January 2027. Tiered pricing moved to January. Feature freeze is the evening of 30 Dec (v1.0.0).
- Packaging release order: API first (**done 23 Dec**), web merge after.

## `chore/deps` (after cutover, one step at a time)

Verified 2026-11-02 that nothing in `npm audit --omit=dev` blocks the release.

**All steps done.** Steps 1–3 and 5 were merged on 26 Dec (PR #66 and #67) and the API with Zod 4 was released on 27 Dec (production API at `10a7adf`), before the opening stock instead of after the parallel run as first planned. High findings that stay: `effect` and `deepmerge-ts` through the Prisma CLI. Decisions and the Prisma 7 plan: `.scratch/api-hardening/issues/03-dependabot-triage.md`.

1. Move `shadcn` to `devDependencies`.
2. `npm audit fix` without `--force`.
3. Update the `fast-uri` override.
4. Upgrade Next to a patched 16.x and rebuild all static pages. (**Done early 8 Dec**: `next` and `eslint-config-next` 16.4.6, branch `chore/upgrade-next-16.4.6`.)
5. Zod 4 migration as its own branch.

Never run `npm audit fix --force`.

## After v1

1. Midtrans dynamic QRIS (out of v1 since 2026-12-02). Includes a payment method column for debt repayments, with old rows filled as `CASH` (ADR 0010).
2. Public repo license.
3. Business plan (selling Waregos as a service); case study on the product website after the parallel run.

## Open decisions

- Whether cashiers may see daily profit (`totalProfit` in `/reports/summary` and `/reports/closing`). Currently they can.
- License for the public repo.
