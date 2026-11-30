# 07 — Host disk check

Status: resolved
Type: task
Blocked by: —
Stage: 2 (cutover gate)
ADR: 0006

## What

- `deploy/systemd/waregos-diskcheck.sh`: checks usage of `/` (and the Docker data root if separate). Above 80% → ping `${HC_DISK_URL}/fail` with the numbers in the body; otherwise ping success.
- `deploy/systemd/waregos-diskcheck.service` + `.timer`: daily, `Persistent=true`.
- Ping URL from an env file in `/srv/waregos`, not from the repo.
- Memory and swap checks are out of scope (may follow after cutover).

## Acceptance

- [x] Script tested locally with a fake threshold (e.g. env override) to hit both paths.
- [x] Install steps added to `deploy/README.md`.

## Comments

- 2026-11-30: dikerjakan. Uji lokal terhadap stub HTTP healthchecks: `DISK_THRESHOLD=99` → ping `<url>` + exit 0; `DISK_THRESHOLD=1` → ping `<url>/fail` dengan body `DISK > 1%: / 29% (...)` + exit 1; dua filesystem (`/` + tmpfs) dilaporkan berdua, path di filesystem sama dicek sekali, path tak ada dilewati; `HC_DISK_URL` kosong / ambang bukan angka / healthchecks tak terjangkau → exit != 0. shellcheck bersih.
- Keputusan kecil: URL di `/srv/waregos/diskcheck.env` (bukan `.env` Compose, karena format EnvironmentFile systemd berbeda); service `DynamicUser=yes` tanpa grup docker, jadi Docker data root tidak dibaca dari `docker info` tapi dari `DISK_PATHS` (default `/ /var/lib/docker`, root bawaan; daemon.json VPS tidak mengubahnya).
- Sisa di VPS (tiket 10/13): pasang unit, run pertama hijau, uji alarm sekali dengan `DISK_THRESHOLD=1` (langkah di deploy/README.md).

