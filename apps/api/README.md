# @waregos/api

The Waregos REST API: Fastify 5, Prisma, JWT and Zod, bundled with tsup into `dist/index.js`.

The full request flow, response format and domain rules (roles, stock, cost, debt) are in [`docs/architecture.md`](../../docs/architecture.md). This README is a short starting point.

## Running

From the repository root (see the main [`README.md`](../../README.md) for database setup):

```sh
cp apps/api/.env.example apps/api/.env   # fill in DATABASE_URL, JWT_SECRET, CORS_ORIGINS
npm run dev                              # API on http://localhost:3001 (tsx watch), together with the web
```

The API exits at startup if `JWT_SECRET` or `DATABASE_URL` is empty. `CORS_ORIGINS` must be set for browsers to call the API (in development: `http://localhost:3000`). Each variable is explained in [`.env.example`](.env.example).

| Command (`-w @waregos/api`) | Purpose |
|---|---|
| `npm run dev` | `tsx watch src/index.ts` |
| `npm run build` | Bundle with tsup into `dist/` |
| `npm run start` | Run `dist/index.js` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |

## Structure

```
src/
  index.ts          env validation, plugins, module mounting, GET /health
  plugins/          prisma, jwt (authenticate / adminOnly), cors
  modules/<name>/   one folder per domain area
  shared/           response envelope, error handler, logger, pagination,
                    expiry layers, debt ledger, line totals, trust proxy, body limit (+ *.test.ts)
Dockerfile          production image (built in GitHub Actions)
```

Every module follows the same pattern:

- **`*.route.ts`**: authentication (`preHandler: [app.authenticate]` or `[app.adminOnly]`), Zod `safeParse` validation, then the audit log.
- **`*.service.ts`**: business logic in a class that takes a `PrismaClient` and throws the module's own error class.
- **`*.schema.ts`**: Zod schemas.

| Module | Prefix |
|---|---|
| `auth` | `/api/auth` |
| `users` | `/api/users` |
| `catalog` | `/api/catalog` |
| `products` | `/api/products` |
| `stock` (purchases) | `/api/purchases` |
| `stock` (corrections) | `/api/stock` |
| `transactions` | `/api/transactions` |
| `debt` | `/api/debts` |
| `reports` | `/api/reports` |
| `audit` | `/api/audit` |

## Rules for code changes

- The user's role is always read from the database, never from the token.
- Cashiers must not see cost data. Cost endpoints stay `adminOnly`, and services clear cost fields for cashiers.
- Stock changes happen inside `prisma.$transaction`, with an atomic SQL `UPDATE` and one `StockMovement` row, followed by `ActivityService.log`.
- Purchase records are never changed or deleted.
- Every new error code needs an Indonesian `message`, because the web shows it to users.

## Tests

There is no test runner yet. Each `*.test.ts` file is a `node:assert` script:

```sh
npm run typecheck -w @waregos/api
npx tsx apps/api/src/shared/expiry-layers.test.ts   # "expiry-layers: semua tes lulus"
npx tsx apps/api/src/shared/trust-proxy.test.ts
npx tsx apps/api/src/shared/input-limits.test.ts
npx tsx apps/api/src/shared/body-limit.test.ts
npx tsx apps/api/src/shared/line-totals.test.ts
```
