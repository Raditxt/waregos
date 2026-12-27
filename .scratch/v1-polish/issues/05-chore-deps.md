# 05 — `chore/deps`: upgrade dependensi

Status: resolved
Type: task
Blocked by: `.scratch/vps-migration/issues/14-cutover.md`
Jadwal: 2026-12-16
Sumber: `.scratch/api-hardening/issues/03-dependabot-triage.md` dan `docs/roadmap.md` bagian `chore/deps`

## What

Satu langkah per commit, di branch `chore/deps` (tidak di-push oleh agent):

1. Pindahkan `shadcn` ke `devDependencies`.
2. `npm audit fix` **tanpa `--force`** (termasuk `follow-redirects`, `fast-uri` 3.1.9 / 4.2.3+).
3. Perbarui override `fast-uri` kalau masih perlu.
4. Upgrade `next` ke **>= 16.4.6** (16.x, bukan major baru); rebuild semua halaman static export.
5. **Zod 3 → 4 di branch terpisah** (`chore/zod-4`), bukan di branch ini. Ini menutup advisory `zod` yang
   menyentuh runtime API.

Jangan pernah `npm audit fix --force`.

## Validasi (belum ada CI, jadi lokal)

Setelah tiap langkah:

- `npm run typecheck -w @waregos/api`
- `cd apps/web; npx tsc --noEmit`
- `npm run build`
- semua skrip `*.test.ts` yang terdaftar di `CLAUDE.md`

## Acceptance

- [ ] Langkah 1–4 masing-masing satu commit, validasi di atas lulus setelah tiap commit.
- [x] `npm audit --omit=dev` sebelum dan sesudah dicatat di Comments (jumlah per tingkat).
- [x] `next` terpasang >= 16.4.6; `npm run build` menghasilkan semua halaman di `apps/web/out`.
- [x] Zod 4 dikerjakan di branch terpisah dengan validasi yang sama, atau dicatat sebagai sisa dengan alasan.

## Comments

- 2026-12-08 (agent): langkah 4 dimajukan (disetujui PM 7 Des), branch `chore/upgrade-next-16.4.6`, bukan
  `chore/deps`. `next` dan `eslint-config-next` 16.2.9 → **16.4.6** (exact), `react`/`react-dom` tetap 19.2.4
  (peer `next` 16.4.6 masih `^19.0.0`). Ikut terbawa: `sharp` 0.34.5 → 0.35.6 dan salinan `postcss` di dalam
  `next` 8.4.31 → 8.5.23. `next.config.ts` tidak berubah. Validasi lokal: typecheck API dan web lulus,
  `npm run build` menghasilkan 14 halaman statis di `apps/web/out`, kelima skrip `*.test.ts` lulus,
  `next dev -H 127.0.0.1` jalan (`/login/`, `/dashboard/`, `/pos/`, `/products/`, `/reports/` 200 lewat
  HTTP, tanpa error di terminal; login admin di browser dan konsol browser belum dicek agent).
  `npm audit --package-lock-only`:
  critical 2 → 1, high 12 → 10 (`next`, `postcss`, `sharp` hilang); sisa critical `cross-spawn` (dev tooling,
  langkah 1–2 / PR Dependabot #32). Lint web: 0 error, 2 warning baru dari aturan
  `@next/next/no-location-assign-relative-destination` (`app/error.tsx`, `lib/api.ts`), dibiarkan.
  Dev server tetap diikat ke `127.0.0.1` (lebih aman, tidak ada yang butuh akses LAN ke web dev).

- 2026-12-26 (agent): langkah 1–3 di branch `chore/deps` (satu commit), langkah 5 di `chore/zod-4` di atasnya. Jangan
  di-merge sebelum paralel run selesai (12 Jan 2027). Keputusan per paket dan rencana Prisma 7 ada di
  `.scratch/api-hardening/issues/03-dependabot-triage.md`.
  - `npm audit --omit=dev`: 20 (12 high, 8 moderate) → 5 high setelah langkah 1–3 → 4 high setelah Zod 4.
  - Validasi setelah langkah 1–3 dan setelah Zod 4: typecheck API dan web, semua `*.test.ts`, lint web (0 error,
    2 warning lama), dan `npm run build` lulus. Image API dibangun lokal dan uji asapnya lolos.
    Belum dicek: alur di browser dan API dengan database.
  - **Zod 4, bug yang dicegah:** `.default()` sekarang tetap terisi setelah `.partial()`. Tanpa perbaikan, PATCH
    produk yang hanya mengirim harga akan mereset `minStock` ke 5 dan `expiryAlertDays` ke 7. Typecheck dan tes lama
    tidak menangkapnya; sekarang dijaga `products.schema.test.ts`.
  - 2.226 input dibandingkan antara Zod 3 dan 4. Sisa beda: teks pesan bawaan (tetap bahasa Inggris, field tanpa
    pesan sendiri), UUID harus sesuai RFC (semua id dibuat Prisma `uuid()`), datetime wajib memuat detik (web tidak
    mengirim `purchasedAt`), dan bilangan bulat di atas 2^53 − 1 ditolak.

- 2026-12-27 (agent): selesai. PR #66 dan #67 di-merge 26 Des, API dirilis Raditya 27 Des (`10a7adf`), dimajukan dari
  rencana 12 Jan supaya tidak rilis di tengah pengisian stok. Alur API dengan database lokal dan form edit produk di
  browser sudah diuji sebelum rilis; rinciannya di `docs/history.md`. Kriteria pertama tidak dicentang: langkah 1–3
  digabung dalam satu commit, bukan satu commit per langkah.
