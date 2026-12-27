# @waregos/web

The Waregos web application: Next.js 16, React 19, Tailwind CSS 4, shadcn/ui, Zustand and Recharts. It is the only client for admins and cashiers (ADR 0004), and it is responsive so that it also works on a phone.

The system overview and deployment diagram are in [`docs/architecture.md`](../../docs/architecture.md).

## Static export, no server code

[`next.config.ts`](next.config.ts) uses `output: 'export'`. The build produces static HTML, JS and CSS in `out/`, hosted on Cloudflare Pages. As a result:

- There are no server components, route handlers or `next/image` optimization. Everything renders in the browser.
- All data comes from the API through [`src/lib/api.ts`](src/lib/api.ts) (axios). The login token is kept in `localStorage`, and 401 responses are handled in one place.

## API URL

The API URL is read **only** in [`src/lib/config.ts`](src/lib/config.ts), from `NEXT_PUBLIC_API_URL`. It defaults to `http://localhost:3001/api`, so local development needs no env file.

The value is **fixed at build time**: changing it requires a new build. See [`.env.example`](.env.example).

## Running

From the repository root:

```sh
npm run dev                          # web on http://localhost:3000, together with the API
npm run build                        # static export to apps/web/out
cd apps/web; npx tsc --noEmit; cd ../..
npx tsx apps/web/src/lib/config.test.ts   # "config: semua tes lulus"
npx tsx apps/web/src/lib/packages.test.ts # "packages: semua tes lulus"
npx tsx apps/web/src/lib/cart.test.ts     # "cart: semua tes lulus"
npx tsx apps/web/src/lib/receipt.test.ts  # "receipt: semua tes lulus"
npx tsx apps/web/src/lib/cancellation.test.ts # "cancellation: semua tes lulus"
```

## Screens

Each screen has its own folder in `src/app/`. After login, every `layout.tsx` wraps `AppShell`.

| Screen | Folder | Role |
|---|---|---|
| Login | `login/` | everyone |
| Dashboard | `dashboard/` | Admin, Cashier |
| Kasir / POS | `pos/` | Admin, Cashier |
| Produk (products) | `products/` | Admin, Cashier |
| Closing | `closing/` | Admin, Cashier |
| Hutang (customer debt) | `debts/` | Admin, Cashier |
| Pembelian (purchases) | `purchases/` | Admin |
| Daftar Nota (sales) | `transactions/` | Admin |
| Laporan (reports) | `reports/` | Admin |
| Users | `users/` | Admin |
| Audit Log | `audit/` | Admin |

Hiding admin screens in the web is only a convenience. The API enforces the actual restrictions.

How each screen is used is described in the [User Guide](../../USER_GUIDE.md). Update it when a label or flow changes.

## Conventions

- All interface text is in Indonesian.
- Error messages come from the API `message` first, then from the error-code map in `lib/api.ts`.
- shadcn/ui components live in `src/components/ui/`, and the layout (AppShell, Sidebar) in `src/components/layout/`.
