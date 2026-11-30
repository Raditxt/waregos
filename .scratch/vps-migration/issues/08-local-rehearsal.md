# 08 — Local smoke test of the stack

Status: resolved
Type: task
Blocked by: 04, 05, 09 (test bucket and test check only)
Stage: 2
Estimate: ~45 min
ADR: 0006, 0007

## What

Raditya runs `deploy/compose.yaml` on the laptop with a local `.env` and test credentials. The images (API and backup) are the ones built from `main`, pulled from GHCR by full commit SHA. This is a smoke test; the full backup → restore round trip happens on the VPS in ticket 10b.

## Acceptance

- [x] `compose up` → bootstrap roles → `migrate` → `api` healthy → log in from the local web.
- [x] One `backup` run to the **test** R2 bucket, success ping received.
- [x] Anything that differed from `deploy/README.md` is fixed in the repo before ticket 10.

## Comments
- 2026-11-24: bloker 09 sudah lepas (VM-09 resolved; bucket uji dan check uji tersedia).
  05 juga resolved, jadi yang tersisa hanya 04, yang sudah resolved.
- 2026-11-30: dijalankan Raditya di laptop, lolos.
  - Image dari `main` `f8002b6`: pull OK.
  - Restore freeze dump: 1 error, yang diharapkan (`schema "public" already exists`).
  - `migrate`: 14 migrations found, no pending migrations. `api` healthy.
  - Login admin dari web lokal OK (18 produk).
  - Backup OK: `waregos-20261130-083617Z.dump.age`, 43864 byte, 109 baris daftar isi. Ping check uji hijau.
  - Perbedaan dari `deploy/README.md` sudah diperbaiki di sana: image dari GHCR, override port
    laptop, kebutuhan user untuk login, `\password` satu per paste, dan langkah beres-beres.
