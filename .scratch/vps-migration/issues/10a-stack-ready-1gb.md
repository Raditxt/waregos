# 10a — Stack ready to pull for the 1 GB host

Status: ready-for-agent
Type: task
Blocked by: None
Stage: 2
Schedule: 2026-12-04
ADR: 0005 (revision 2026-12-02), 0006
Host: Nevacloud Nevalite 1GB (1 vCPU, 1 GB RAM + 2 GB swap, 20 GB NVMe), Waregos only.

## Why

`deploy/compose.yaml` still has the limits for the old 4 GB shared host (`db` 768 MB, `api` 384 MB,
`cloudflared` 128 MB, `backup` 256 MB, `shared_buffers=192MB`). VM-10 on 5 Dec must be able to pull and start the
stack on the 1 GB host without editing anything on the server.

## Decisions to apply (Tech Lead, 2026-12-02)

| Service | `mem_limit` | Other |
|---|---|---|
| `db` | 384 MB | `shared_buffers=96MB` |
| `api` | 256 MB | `--max-old-space-size` below the limit |
| `cloudflared` | 64 MB | |
| `backup` | 128 MB | the plaintext dump lives in a tmpfs that counts toward the limit; check the dump size fits |

Total of all limits about **830 MB**. These are starting values; **the final numbers come from `docker stats`**
(VM-10 baseline, VM-10b peak during a backup). Upgrade rule: memory steadily above 70% means Nevalite 2GB, not
tighter limits.

## Steps

1. Branch from `main`, change `deploy/compose.yaml` to the values above (plus `--max-old-space-size` and
   `max_connections` if needed to fit), update `deploy/README.md` if it quotes the old numbers.
2. Local check: `docker compose -f deploy/compose.yaml config` is valid; bring the stack up on the laptop with the
   rehearsal steps from VM-08 and read `docker stats --no-stream`; run one backup to the **test** R2 bucket and watch
   the `backup` container stay under 128 MB.
3. After Raditya merges to `main`: **make sure the `images.yml` workflow is green on `main` and the latest API image
   is in GHCR** (tag = full SHA of that `main` commit). That SHA is what VM-10 checks out.

## Acceptance

- [ ] `deploy/compose.yaml` on `main` has the limits above and `shared_buffers=96MB`; total limits about 830 MB.
- [ ] Laptop run: `docker stats` per container noted in Comments, backup ran under its limit.
- [ ] `images.yml` green on `main`, latest API (and backup) image present in GHCR; SHA noted in Comments for VM-10.

## Comments
