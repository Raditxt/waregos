# 05 — `chore/deps`: upgrade dependensi

Status: ready-for-agent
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
- [ ] `npm audit --omit=dev` sebelum dan sesudah dicatat di Comments (jumlah per tingkat).
- [ ] `next` terpasang >= 16.4.6; `npm run build` menghasilkan semua halaman di `apps/web/out`.
- [ ] Zod 4 dikerjakan di branch terpisah dengan validasi yang sama, atau dicatat sebagai sisa dengan alasan.

## Comments
