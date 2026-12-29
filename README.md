# Waregos

A web-based point-of-sale and inventory system for small grocery stores, built for **Toko Rabay Orange**, a family-run shop in Indonesia.

> **Status: not in daily use yet.** The application has run on its production server since 15 December 2026. Opening stock is entered on 27–28 December, followed by a parallel run with the paper notebook. Target for v1: mid-January 2027.

## Documentation

| Document | For |
|---|---|
| [User Guide](USER_GUIDE.md) | Cashiers and shop owners: daily use |
| [Emergency Guide](EMERGENCY_GUIDE.md) | The shop: what to do when the system is unavailable (print it) |
| [Architecture](docs/architecture.md) | Developers: code layout, request flow, domain rules, deployment |
| [Glossary](GLOSSARY.md) | Domain terms and their Indonesian names in the interface |
| [Decision records](docs/adr/) | The reasons behind the technical decisions |
| [Deployment](deploy/README.md) and [restore drill](docs/restore-drill.md) | Operators: running the server and proving that backups work |
| [Roadmap](docs/roadmap.md) and [history](docs/history.md) | Plans, progress and lessons learned |
| [Security policy](SECURITY.md) | Reporting a vulnerability |

## The problem

Small shops lose money in ways that are easy to miss:

1. **Expired goods on the shelf**, found only when a customer complains.
2. **Dead stock**: money tied up in goods that have not sold for months.
3. **Cash differences** at the end of the day that nobody can trace.

Waregos replaces the paper notebook and warns about expiring goods and dead stock. Its daily closing shows cash differences the same evening.

## Features

- **Point of sale** with cash and customer credit. Products are found by name, SKU or typed barcode, and can be sold per piece or per package.
- **Purchases** with moving-average cost and an expiry date per batch.
- **Opening stock**, recorded separately from spending.
- **Stock and cost corrections** that leave the original purchase records untouched.
- **Alerts** for low stock, near-expiry goods and dead stock.
- **Customer debt** linked to the point of sale.
- **Daily closing** to compare the cash drawer with recorded cash sales and debt repayments.
- **Reports** on sales, profit and stock movements, plus an audit log.
- **Two roles**, Admin and Cashier. Cashiers never see purchase prices or profit per product.
- **Responsive interface** for phones and laptops, with light and dark themes.

Not available yet: camera barcode scanning, tiered pricing and QRIS payments.

## Technical highlights

**Data integrity**

- Stock changes run inside database transactions as atomic SQL updates, backed by a `CHECK (stock >= 0)` constraint. Two cashiers selling the last item at once cannot make stock negative.
- Every stock change writes a `StockMovement` row with the stock before and after.
- Moving-average cost is computed in a single SQL `UPDATE`, and each sale item stores its own cost, so corrections affect only future sales (ADR 0001).
- Purchase records are immutable. Mistakes are fixed with audited corrections.
- Customer debt is an append-only ledger guarded by a Postgres advisory lock per customer.
- Checkout uses an idempotency key, so a repeated request does not create a second sale.
- Expiry is derived per batch when read. Stock without a known batch is reported as untracked, not guessed (ADR 0003).

**Security**

- The user's role is read from the database on every request, never from the token. Deactivating an account or changing its password ends all its sessions.
- Cost data is removed for cashiers on the server, not only hidden in the interface.
- Login rate limiting, bcrypt, Helmet, a CORS allowlist, Zod validation and a 64 KiB body limit.
- Client IP addresses are trusted only from a configured proxy subnet (ADR 0008).

**Operations**

- Docker images are built in GitHub Actions, tagged with the commit SHA and released by hand (ADR 0006).
- Database backups are encrypted with `age`, sent to Cloudflare R2 every six hours and monitored by healthchecks.io (ADR 0007).
- The move to the production server went ahead only after a real backup had been restored and tested.
- The server exposes no web ports. The API is reached through Cloudflare Tunnel (ADR 0005).

## Architecture

```
Browser (admin or cashier, laptop or phone)
   │
   ├──▶ Web: Next.js static export on Cloudflare Pages
   │
   └──▶ API: Fastify (Node.js) ──▶ PostgreSQL
              on one VPS, behind Cloudflare Tunnel
```

| Part | Technology |
|---|---|
| API | Node.js 22, Fastify 5, Prisma 6, Zod, JWT |
| Database | PostgreSQL 17 |
| Web | Next.js 16 (static export), React 19, Tailwind CSS 4, shadcn/ui, Zustand, Recharts |
| Monorepo | Turborepo, npm workspaces, TypeScript |
| Infrastructure | Docker Compose, Cloudflare Pages, Tunnel and R2, GitHub Actions, GHCR, healthchecks.io |

```
apps/
  api/         REST API (Fastify)
  web/         Responsive web application (Next.js, static export)
packages/
  database/    Prisma schema, migrations, seed
  types/       Types shared by the API and the web
  utils/       Shared utilities (shop time zone, invoice numbers, input limits)
deploy/        Production stack: Compose, backup job, systemd units, database roles
scripts/       Helper scripts (fetch a backup, restore drill, production API check)
docs/          Roadmap, history, architecture, runbook and decision records
```

## Running locally

Requirements: Node.js 22 or later, npm and a local PostgreSQL server.

```sh
npm install

# 1. Copy the example files and fill them in (each variable is explained in the file)
cp apps/api/.env.example apps/api/.env                     # DATABASE_URL, JWT_SECRET, CORS_ORIGINS
cp packages/database/.env.example packages/database/.env   # DATABASE_URL, DIRECT_URL

# 2. Prepare the database. Localhost only: the "Datasource" line printed by Prisma must say localhost:5432
npm run db:deploy -w @waregos/database
npm run db:seed   -w @waregos/database

# 3. Start the API and the web
npm run dev
```

The API runs on `http://localhost:3001` and the web on `http://localhost:3000`. The development seed creates two sample accounts: `admin` / `admin123` (Admin) and `ibu` / `kasir123` (Cashier). **Never use these passwords outside local development.**

### Environment variables

| Variable | Used by | Required | Purpose |
|---|---|---|---|
| `DATABASE_URL` | api, database | yes | Postgres connection |
| `DIRECT_URL` | database | yes | Direct connection for Prisma migrations |
| `JWT_SECRET` | api | yes | Signs login tokens (at least 32 characters in production) |
| `CORS_ORIGINS` | api | yes | Comma-separated web origins allowed to call the API |
| `TRUST_PROXY_CIDRS` | api | production | Trusted proxy CIDRs for client IP addresses (ADR 0008) |
| `API_PORT`, `API_HOST`, `NODE_ENV` | api | no | Default to `3001`, `0.0.0.0` and `development` |
| `SEED_ADMIN_USERNAME`, `SEED_ADMIN_PASSWORD` | database | production seed | First admin account when `NODE_ENV=production` |
| `NEXT_PUBLIC_API_URL` | web | no | API base URL, fixed at build time. Defaults to `http://localhost:3001/api` |

To change the web default, copy `apps/web/.env.example` to `apps/web/.env.local`. The production stack has its own variables in [`deploy/.env.example`](deploy/.env.example).

### Verification

Run these before considering a change finished:

```sh
npm run typecheck -w @waregos/api
cd apps/web; npx tsc --noEmit; cd ../..
npx tsx apps/api/src/shared/expiry-layers.test.ts
npx tsx apps/api/src/shared/trust-proxy.test.ts
npx tsx apps/api/src/shared/input-limits.test.ts
npx tsx apps/api/src/shared/body-limit.test.ts
npx tsx apps/api/src/shared/line-totals.test.ts
npx tsx apps/api/src/modules/products/products.schema.test.ts
npx tsx packages/utils/src/moving-average-cost.test.ts
npx tsx apps/web/src/lib/config.test.ts
npx tsx apps/web/src/lib/packages.test.ts
npx tsx apps/web/src/lib/cart.test.ts
npx tsx apps/web/src/lib/purchase-lines.test.ts
npx tsx apps/web/src/lib/receipt.test.ts
npx tsx apps/web/src/lib/cancellation.test.ts
```

There is no test runner yet. Each `*.test.ts` file is a `node:assert` script that prints `semua tes lulus` ("all tests passed").

To rehearse a clean installation in Docker (empty database, migrations, seed, API on port 3002), copy `.env.rehearsal.example` to `.env.rehearsal`, fill it in and run:

```sh
docker compose -f docker-compose.rehearsal.yml --env-file .env.rehearsal up --build
```

## Conventions

- Commits follow [Conventional Commits](https://www.conventionalcommits.org/).
- One branch per feature, merged into `main` through a pull request.
- New architecture decisions are recorded in `docs/adr/`.
- Documentation is in English. The interface, API messages and code comments are in Indonesian.

## License

No license has been chosen yet. Until a `LICENSE` file is added, all rights are reserved by the repository owner.
