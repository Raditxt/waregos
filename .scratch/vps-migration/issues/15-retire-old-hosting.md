# 15 — Retire Railway and Supabase

Status: ready-for-human
Type: task
Blocked by: 14, plus a few stable days after cutover
Stage: 7
Schedule: January 2027
ADR: 0005, 0007

## Steps

Not to be confused with the Biznet VPS: that term simply ends on 2026-12-09 and is not renewed (ADR 0005 revision 2026-12-02); there is nothing to migrate off it.

1. Disable `db-backup.yml` (Supabase); keep the last artifact until it expires.
2. Remove `pull-latest-backup.ps1`'s GitHub-artifact path if ticket 06 kept it.
3. Stop the Railway project; delete the Supabase project.
4. Remove Railway/Supabase mentions that are no longer true (`CLAUDE.md`, README).

## Acceptance

- [ ] Nothing in production depends on Railway or Supabase.
- [ ] Roadmap stage 7 marked done.

## Comments
- 2026-12-02: dijadwalkan Januari 2027.
- 2026-12-26: `railway.json` sudah dihapus lebih awal (tidak dipakai sejak Railway berhenti). `db-backup.yml` dan jalur GitHub di
  `pull-latest-backup.ps1` tetap ada sampai langkah 1 dan 2.
