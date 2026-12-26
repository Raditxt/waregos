# Deployment

The Waregos production stack on the VPS: Postgres, the API and Cloudflare Tunnel (ADR 0006, 0007, 0008). Raditya runs every step here by hand. Nothing deploys automatically.

## Contents

| File | Purpose |
|---|---|
| `compose.yaml` | The `db`, `api` and `cloudflared` services, plus `migrate` and `backup` (profile `ops`) |
| `.env.example` | Every variable, without secrets |
| `sql/bootstrap-roles.sql` | The roles `waregos_owner`, `waregos_app` and `waregos_backup`, without passwords |
| `postgres-tag` | Postgres image tag used as the base of the backup image. Must match `POSTGRES_TAG` in `.env` |
| `backup/` | Image and script for the backup job (ADR 0007) |
| `systemd/` | Host timers: backup every 6 hours, disk check every day |

## Layout on the VPS

```
/srv/waregos/
  .env        # secrets, chmod 600, from deploy/.env.example
  diskcheck.env  # HC_DISK_URL only, chmod 600 (see "Disk check")
  repo/       # read-only clone, checked out at the same SHA as API_IMAGE_TAG
```

`/srv/waregos` must have mode 0755: the disk check service runs as a dynamic user and needs to read the script in `repo/`. The secrets stay protected because `.env` and `diskcheck.env` are both 0600.

Run every command from `/srv/waregos`. For short:

```sh
alias dc='docker compose -f repo/deploy/compose.yaml --env-file .env'
```

## First run (empty database)

```sh
dc up -d db
dc cp repo/deploy/sql/bootstrap-roles.sql db:/tmp/bootstrap.sql
dc exec db psql -U postgres -d waregos -v ON_ERROR_STOP=1 -f /tmp/bootstrap.sql
dc exec db rm /tmp/bootstrap.sql
dc exec db psql -U postgres -d waregos   # then:
#   \password waregos_owner
#   \password waregos_app
#   \password waregos_backup
# The values must be exactly the same as in .env.
```

**Paste the `\password` commands one at a time**, on the VPS and on the laptop: paste one line, enter and repeat its password, then continue with the next. If several lines are pasted together, the next line is read as the password. The symptom is that the restore still works (the local socket needs no password) but `migrate` fails with `P1000`. To fix it, repeat all three `\password` commands.

Then do one of the following:

- **Data from a dump:** restore **as `waregos_owner`**, not `postgres`. Only one error is allowed: `schema "public" already exists`. Any other error means the restore failed. The dump already contains `_prisma_migrations`, so a following `migrate` must report that there is nothing to apply, unless the image is newer than the dump.
- **New database without data:** `dc --profile ops run --rm migrate`.

The seed is **never** run on the VPS.

Then run `dc up -d api`, and `cloudflared` once the tunnel is ready.

## Release

The migration files are inside the API image, so the new image must be pulled before `migrate`. With the old tag, `migrate` uses the old image and does not see the new migrations.

1. Back up manually: `dc --profile ops run --rm --no-deps backup`.
2. `git -C repo fetch && git -C repo checkout <sha>`.
3. In `.env`, change `API_IMAGE_TAG` to the new SHA and keep the old SHA as a comment.
4. `dc pull`.
5. If the release contains a migration: `dc --profile ops run --rm migrate`. Read the `Datasource` line: it must say `db:5432`.
6. `dc up -d`.

## Backup (ADR 0007)

Every 6 hours a systemd timer on the host runs the `backup` service: `pg_dump` as `waregos_backup` into tmpfs, a check of the dump's table of contents, `age` encryption, upload to R2, a size check in R2, then a ping to healthchecks.io (`/fail` if any step failed). No copy stays on the VPS. The image is `ghcr.io/raditxt/waregos-backup:<API_IMAGE_TAG>`, built by the `images` workflow together with the API image.

Fill in the "Backup" variables in `.env` first. To back up manually:

```sh
dc --profile ops run --rm --no-deps backup
# success: "OK: waregos-<time>.dump.age (<n> byte, ...)" and exit 0
```

During encryption, the plaintext dump and its `.age` copy are both in the tmpfs `/work`, and tmpfs counts towards the 128m `mem_limit`. A rehearsal with about one year of dummy data (a 16 MB dump) peaked at about 100 of 128 MiB. If the production dump grows beyond 10 MB, raise the `backup` limit to 192m (together with `memswap_limit`) and the `/work` tmpfs to 96m in a commit. Do not lower them (ADR 0006).

Install the timer (once):

```sh
sudo install -m 0644 repo/deploy/systemd/waregos-backup.service repo/deploy/systemd/waregos-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now waregos-backup.timer
systemctl list-timers waregos-backup.timer   # next run
journalctl -u waregos-backup.service -n 50   # log of the last run
```

Test the alarm once (healthchecks must send an email), then return to normal. Do this before enabling the timer or between two scheduled runs, so that the count of consecutive scheduled runs is not broken:

```sh
dc --profile ops run --rm --no-deps -T -e PGPASSWORD=salah-uji-alarm backup   # must FAIL at "koneksi database" (database connection), DOWN email
sudo systemctl start waregos-backup.service                                   # normal run, check is green again, UP email
```

After a unit in `repo/deploy/systemd/` changes, repeat `install` and `daemon-reload`.

To prove that a backup can be restored (every month, and after a Postgres major upgrade), follow `docs/restore-drill.md` on the laptop.

For a Postgres minor upgrade: back up manually, change `deploy/postgres-tag` in a commit (the backup image is rebuilt with it), then set the same `POSTGRES_TAG` in `.env` and run `dc up -d db`. Each backup logs the `pg_dump` and server versions, so a mismatch is visible.

## Disk check (ADR 0006)

A daily systemd timer runs `systemd/waregos-diskcheck.sh` on the host, not in a container. It checks `/` and `/var/lib/docker` (only once if they share a filesystem). Above 80% it pings `/fail` on the `waregos-disk` check at healthchecks.io with the figure; otherwise it sends a success ping. The service runs as a dynamic user without root or the docker group. Memory and swap are not checked yet.

The ping URL is stored separately from `.env`, because systemd does not read Compose's `.env` format:

```sh
sudo install -m 0600 /dev/null /srv/waregos/diskcheck.env
sudo nano /srv/waregos/diskcheck.env   # content: HC_DISK_URL=https://hc-ping.com/<uuid>  (no trailing /)
```

Install the timer (once):

```sh
sudo install -m 0644 repo/deploy/systemd/waregos-diskcheck.service repo/deploy/systemd/waregos-diskcheck.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl start waregos-diskcheck.service   # first run; the healthchecks dashboard must turn green
journalctl -u waregos-diskcheck.service -n 20    # "OK <= 80%: / <n>% (...)"
sudo systemctl enable --now waregos-diskcheck.timer
systemctl list-timers waregos-diskcheck.timer
```

Test the alarm once (healthchecks must send an email), then return to normal:

```sh
sudo systemd-run --wait --pipe -p DynamicUser=yes -p EnvironmentFile=/srv/waregos/diskcheck.env \
  -E DISK_THRESHOLD=1 /bin/sh /srv/waregos/repo/deploy/systemd/waregos-diskcheck.sh
sudo systemctl start waregos-diskcheck.service   # success ping again, check returns to green
```

## Rollback

- Migrations are **compatible with the previous image** (expand/contract), so a rollback means restoring the old `API_IMAGE_TAG`, running `git -C repo checkout <old-sha>`, then `dc pull && dc up -d`.
- If a migration cannot be made compatible, the manual backup in step 1 is mandatory and **rollback means restore**.

## Checks after changing `compose.yaml` (ADR 0008)

Docker writes its own iptables rules and bypasses UFW, so check directly:

```sh
dc config | grep -n 'published' || echo "tidak ada port"   # must print: tidak ada port (no ports)
ss -tlnp | grep -E ':3001|:5432' || echo "aman"              # must print: aman (safe)
docker network inspect waregos_internal --format '{{range .Containers}}{{.Name}} {{end}}'
```

The `internal` network may contain only `db`, `api`, `backup` and `cloudflared`. The `backup` container appears only while a backup is running. The subnet is `10.89.10.0/24`. If it changes, `TRUST_PROXY_CIDRS` must change with it.

`scripts/uji-api-produksi.ps1` checks the API from outside and is run on the laptop: health, security headers, CORS, a port scan, the login rate limit with a forged `X-Forwarded-For`, and login.

## Testing on a laptop

Use `deploy/.env.local` (never committed) and images built from `main` in GHCR. The packages are public, so `docker login` is not needed.

### Port override (laptop only)

`compose.yaml` deliberately opens no ports (ADR 0008). To let the local web log in, open the API port in a separate file **outside the repository**, `$HOME\waregos-laptop.yaml`:

```yaml
services:
  api:
    ports: ["127.0.0.1:3001:3001"]
```

- The local web (`npm run dev --workspace apps/web`) calls `http://localhost:3001/api`, the default `NEXT_PUBLIC_API_URL`. Stop the development API first if it is using port 3001.
- Set `CORS_ORIGINS=http://localhost:3000` in `.env.local`.
- **Never use this on the VPS** (ADR 0008).

### Starting the stack

In PowerShell, from the repository root:

```powershell
function dc { docker compose -f deploy/compose.yaml -f $HOME\waregos-laptop.yaml --env-file deploy/.env.local @args }
$sha = git rev-parse origin/main   # after git fetch; the `images` workflow for this commit must be green
docker pull "ghcr.io/raditxt/waregos-api:$sha"
docker pull "ghcr.io/raditxt/waregos-backup:$sha"
# in .env.local: API_IMAGE_TAG=<full sha>
dc up -d db
```

Alternatively, build locally, for example to test changes that are not on `main` yet:

```powershell
docker build -f apps/api/Dockerfile -t ghcr.io/raditxt/waregos-api:local .
docker build -f deploy/backup/Dockerfile --build-arg POSTGRES_TAG=$(Get-Content deploy/postgres-tag) -t ghcr.io/raditxt/waregos-backup:local deploy/backup
# in .env.local: API_IMAGE_TAG=local
dc up -d db
```

**Do not pipe into `dc`** (`Get-Content x | dc exec -T ...` or `<`): stdin is not passed to a PowerShell function and the command hangs. Copy files into the container with `dc cp`, then run them with `-f` (bootstrap) or by their path in the container (restore).

Bootstrap the roles and passwords as in "First run", using the path `deploy/sql/bootstrap-roles.sql`.

Logging in locally needs a user, so restore a decrypted backup. A database created by `migrate` alone has no accounts, because the seed is not run.

Restore the decrypted dump **as `waregos_owner`**:

```powershell
dc cp <dump-plaintext> db:/tmp/restore.dump
dc exec db pg_restore -U waregos_owner -d waregos --no-owner --no-acl /tmp/restore.dump
# Must show exactly one error: schema "public" already exists
dc exec db rm /tmp/restore.dump
Remove-Item <dump-plaintext>   # do not leave plaintext on the laptop
dc --profile ops run --rm migrate   # must report no pending migrations, or apply those newer than the dump
dc up -d api
```

Check with `dc ps` (`api` must be `healthy`). Then start the local web and log in at `http://localhost:3000`:

```powershell
npm run dev --workspace apps/web
```

### Backup on a laptop

The backup image uses the same tag as the API (`API_IMAGE_TAG`). Fill in the "Backup" variables in `.env.local` with the **test R2 bucket** and the **test healthchecks check**:

```powershell
dc --profile ops run --rm --no-deps backup
```

### Cleaning up

Stop the local web (Ctrl+C), then remove the containers, network and database volume:

```powershell
dc down -v   # -v: deletes the volume holding a copy of production data. Laptop only, never on the VPS.
```
