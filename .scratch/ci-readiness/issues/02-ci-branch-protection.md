# 02 — CI (typecheck + build) dan branch protection di `main`

Status: needs-triage
Type: task
Blocked by: 01 (lint harus lulus dulu)
Jadwal: backlog Januari 2027 (dipindah dari tahap 8 roadmap pada 2026-12-02)

## What

- Workflow GitHub Actions di setiap PR ke `main`: `npm ci`, `npm run typecheck -w @waregos/api`,
  `cd apps/web; npx tsc --noEmit`, `npm run build`, semua skrip `*.test.ts` di `CLAUDE.md`, dan `npm run lint`
  setelah tiket 01 selesai. Action di-pin dengan SHA, permission minimal (`contents: read`).
- Branch protection di `main`: wajib PR, wajib CI hijau. Diatur Raditya di GitHub (bukan agent).

## Acceptance

- [ ] Perlu dirinci lagi saat triage Januari (urutan dengan `chore/deps`, apakah lint wajib dari awal).

## Comments
