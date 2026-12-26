# @waregos/database

Prisma schema, migrations and seed for PostgreSQL. The schema is in [`prisma/schema.prisma`](prisma/schema.prisma) and the migrations are in [`prisma/migrations/`](prisma/migrations/). The domain rules enforced by the database, such as stock never going negative, are described in [`docs/architecture.md`](../../docs/architecture.md).

## ⚠️ Localhost only

Every migration and seed command **may only be run against a local database.**

Before `db:migrate`, `db:deploy` or `db:seed`, read the `Datasource` line printed by Prisma:

```
Datasource "db": PostgreSQL database "waregos", schema "public" at "localhost:5432"
```

If it does **not** say `localhost:5432`, stop. Prisma reads the `.env` file in this package's folder and silently falls back to it when the connection variables are missing from the session. This has happened before (see [`docs/history.md`](../../docs/history.md), 2026-11-02).

Production migrations do not use these commands. They run through the `migrate` service in the VPS stack (see [`deploy/README.md`](../../deploy/README.md)) and are carried out only by the repository owner.

## Setup

```sh
cp packages/database/.env.example packages/database/.env   # fill in DATABASE_URL and DIRECT_URL
```

This file is separate from `apps/api/.env` because the Prisma CLI reads `.env` from this package's folder. The real `.env` file is never committed.

## Commands

Run from the repository root:

```sh
npm run db:generate -w @waregos/database   # regenerate Prisma Client after a schema change
npm run db:migrate  -w @waregos/database   # prisma migrate dev: create a migration (localhost)
npm run db:deploy   -w @waregos/database   # prisma migrate deploy: apply migrations (localhost)
npm run db:seed     -w @waregos/database   # insert initial data (localhost)
npm run db:studio   -w @waregos/database   # browse data in Prisma Studio
```

## Seed

[`prisma/seed.ts`](prisma/seed.ts) has two modes:

| Mode | Users | Categories | Units |
|---|---|---|---|
| Development (default) | `admin` / `admin123` (Admin) and `ibu` / `kasir123` (Cashier) | 7 samples | 7 (`pcs`, `btl`, `bks`, `dus`, `kg`, `gr`, `ltr`) |
| `NODE_ENV=production` | one admin from `SEED_ADMIN_USERNAME` and `SEED_ADMIN_PASSWORD` (at least 12 characters) | none | 7 |

The development accounts are for local use only. The seed uses `upsert`, so it can be run again without overwriting existing data.

## ⚠️ Do not delete the empty migration folder

`prisma/migrations/20261026083052_restock_policy_fields/` is **intentionally empty** (it contains only `-- This is an empty migration.`). `prisma migrate dev --create-only` ran twice, which created two folders named `restock_policy_fields`. The real content is in `20261026083337_restock_policy_fields`.

The empty migration is already recorded in the production database's `_prisma_migrations` table. Deleting the folder would make the repository's migration history disagree with the database. **Keep both.** The full context is in [`docs/history.md`](../../docs/history.md), under "Restock policy, M1".

There are currently 15 migrations, including the empty one. The [restore drill](../../docs/restore-drill.md) uses this number as a reference.
