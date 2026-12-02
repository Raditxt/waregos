# 5. VPS with co-located Postgres behind Cloudflare Tunnel

Status: accepted (2026-11-02), revised 2026-11-09 (provider and size), revised 2026-11-11 (domain and subdomains), **revised 2026-12-02 (provider, size, no sharing, demo; see "Revision 2026-12-02" at the bottom, which overrides the older text where they differ)**. Implementation in progress.

Details: deploy stack in [ADR 0006](0006-vps-deploy-stack.md), backups and restore drills in [ADR 0007](0007-backup-and-restore.md), client IP behind the tunnel in [ADR 0008](0008-client-ip-behind-tunnel.md).

## Context

- Railway is not on a paid plan and runs out around 2026-11-14.
- The Supabase project is in India (`ap-south-1`). One sale runs several queries in sequence inside one transaction, so every millisecond between API and database is multiplied.
- Supabase free projects pause after a week without activity.
- *(Superseded 2026-12-02: the VPS is no longer shared.)* A VPS for a single shop felt wasteful. Raditya's second project, TahuHak (legal-search web app: Next.js with SSR, Postgres, Drizzle), will share the server, which makes one VPS cheaper per project than separate managed services.
- Waregos may later be sold to other shops, so one copyable deployment unit is valuable.

## Decision

- *(Superseded 2026-12-02: provider is now Nevacloud Nevalite 1GB.)* Provider: **Biznet Gio NEO Lite MS 4.2** (2 vCPU, 4 GB RAM, 60 GB disk, 1 IPv4, billed monthly, Rp139.000 + VAT). Ubuntu 24.04 LTS.
  - Hostinger KVM 1 was dropped because its low price requires paying 12–24 months upfront.
  - A 2 GB plan was rejected: OS + Waregos + TahuHak under load was estimated at 1.2–2.35 GB, leaving no room for `pg_dump`, image pulls or upgrades.
- Waregos runs in its own Docker Compose project: Postgres (internal Docker network only), the API, and `cloudflared`.
- No inbound web ports. Cloudflare Tunnel publishes `api.waregos.com`; HTTPS is handled by Cloudflare. Only SSH (key-only) is reachable.
- Domain: `waregos.com`, registered at Cloudflare Registrar (DNSSEC on, WHOIS privacy, auto-renew on). Subdomains:
  - `api.` — the API, through Cloudflare Tunnel.
  - `app.` — the web, as a Cloudflare Pages custom domain, attached at cutover.
  - root and `www.` — an explainer website, later.
  - `demo.` — a demo system, after v1.
- No DNS record ever points at the server's IP address. Everything public goes through the tunnel or Cloudflare Pages.
- CORS at cutover: `CORS_ORIGINS=https://app.waregos.com`, with `https://waregos.pages.dev` kept in the list until the new domain is stable.
- Web stays on Cloudflare Pages.
- Database roles stay as today: owner (migrations), `waregos_app` (DML only), read-only backup role.
- Backups every 6 hours, `age`-encrypted, shipped off the server (Cloudflare R2 by default), with an alarm when a run is missed, and a periodic restore drill. The provider's snapshots are only an extra layer *(superseded 2026-12-02: provider snapshots are not bought)*.
- Images are built in GitHub Actions, never on the VPS.
- *(Superseded 2026-12-02: no other project runs on the server.)* Sharing rules: each project has its own Compose folder, its own Postgres, its own tunnel and domain, and memory limits per container. Waregos never shares a Postgres instance with another project and has priority when memory is short. Swap 2 GB as a safety net.
- Railway is not paid as a bridge. The shop does not sell through the system yet, so a gap after Railway stops only pauses catalog entry.

## Consequences

- Raditya operates the server: security updates, disk, alerts, Postgres upgrades.
- Losing the VPS without a working backup means losing data, so backup alerts and restore drills are mandatory before go-live.
- *(Superseded 2026-12-02.)* A problem in TahuHak can affect the shop; memory limits and separate databases contain most of it.
- Trust-proxy settings in `apps/api/src/index.ts` were made for Railway and must be redone for the tunnel; client-IP and rate-limit tests must be repeated.
- *(Superseded 2026-12-02.)* Cost: split between the shop and the other project; the details are kept outside the repo.
- Moving providers later is a rebuild plus restore, not a rewrite.

## Revision 2026-12-02: Nevacloud Nevalite 1GB, no sharing, demo on Render + Neon

### Context

- The Biznet NEO Lite MS 4.2 term ends on 2026-12-09 and the renewal price went up. It is not renewed.
- TahuHak will not use the Waregos server, so the 4 GB size (sized for two projects) is no longer needed.
- The shop alone needs Postgres, the API and `cloudflared`. The web stays on Cloudflare Pages.
- A sales demo is wanted, but it must never touch the shop's data or server.

### Decision

- Provider: **Nevacloud Nevalite 1GB**, Jakarta region, Pay as You Go at Rp48.000/month: 1 vCPU, 1 GB RAM, 20 GB NVMe, Ubuntu 24.04 LTS. Bought 2026-12-02, SSH key-only login. It stays on 24.04; no upgrade to 26.04 before or during v1.
- The reason is cost: the shop pays for one small server on its own instead of half of a larger one.
- The server runs **only Waregos**. The rules from the original decision that still apply: Postgres on the internal Docker network only, no inbound web ports, Cloudflare Tunnel for `api.`, no DNS record pointing at the server IP, images built in GitHub Actions, backups to R2 with an alarm and restore drills.
- **Swap 2 GB** is set up during hardening.
- **No provider snapshots.** Backups already go offsite to R2 (ADR 0007), and snapshots would add about 20% to the monthly bill permanently.
- No provider panel or one-click apps (Coolify, aaPanel and the like): they use RAM the 1 GB host does not have and open public ports.
- Subdomains are unchanged: `app.` (web, Cloudflare Pages), `api.` (tunnel), root and `www.` (product website), `demo.` (demo).
- **Demo**: Render free tier (API) + Neon free tier (Postgres), dummy data only, built from the same public GHCR image, after cutover. It shares nothing with production: no database, no secrets, no tunnel. Cold starts are acceptable for the demo, never for the shop's POS.

### Rejected options

- **A PC at home**: there is no spare machine.
- **Render / Neon for the shop**: free-tier cold starts would stall the POS at the counter.
- **Oracle Cloud Always Free**: limits have been cut before and capacity is not guaranteed.
- **Provider panels (Coolify, aaPanel)**: RAM and extra public ports, see above.
- **Provider automatic snapshots**: about +20% cost forever for something R2 backups already cover.

### Consequences

- 1 GB RAM plus 2 GB swap is tight. Container memory limits are lower than in ADR 0006; the starting values are in ADR 0006 "Memory limits" and are checked with `docker stats` in VM-10.
- **Upgrade rule:** memory steadily above 70% (or swap used regularly) means moving up to **Nevalite 2GB**, not squeezing the limits further.
- 20 GB disk: the daily disk check (80% threshold) matters more; Docker images and logs must be pruned.
- The server is rebuilt from scratch: hardening, Docker, the stack, then a restore. The VPS tickets (VM-10 to VM-14) run on the new host.
- The demo is a separate deployment with its own seed and its own secrets; a bug there cannot reach the shop.
- Cost is the shop's own; the monthly price above is the public list price.
