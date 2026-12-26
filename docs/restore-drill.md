# Restore drill

Proves that a backup in R2 can be restored into a database the API can use (ADR 0007). Raditya runs it on a **laptop** (Windows PowerShell 5.1, Docker Desktop). It does not touch the VPS, except for one query that counts rows for comparison (step 5). It takes about 20 minutes.

## When

- **Every month.**
- **After every Postgres major upgrade** (for example 17 to 18), on the new version.
- At any time after changing `deploy/backup/` or `deploy/sql/`.

It was also the gate for the cutover on 15 December 2026.

## What you need

| Item | Source |
|---|---|
| Docker Desktop, running | — |
| `age` (`winget install FiloSottile.age`) | — |
| The private `age` key | A copy on a **local disk** of the laptop (for example `D:`). Do not use the Google Drive drive (`G:`): Docker Desktop cannot reliably mount files from it. If the key exists only in the cloud, copy it to a local disk first. The drill also proves that the key can still be reached |
| The **laptop** R2 token (Object Read only, production bucket): endpoint, bucket name, access key ID, secret | Password manager. To test the script: the token for the **test** bucket |
| The `API_IMAGE_TAG` currently running on the VPS | `.env` on the VPS (full SHA) |
| Username and password of one production admin account | Raditya |

Images used: `ghcr.io/raditxt/waregos-api:<API_IMAGE_TAG>` and `ghcr.io/raditxt/waregos-backup:<API_IMAGE_TAG>` (public, no login).

**The plaintext dump is never written to the laptop's disk.** Decryption and `pg_restore` run in the `backup` container, which writes only to tmpfs, as on the VPS.

## 0. New PowerShell session

All values below exist only in this session and disappear when the window is closed. **There is no `.env` file.** The database passwords are random and discarded after the drill; they are not the production passwords.

First take down any other local stack that uses `deploy/compose.yaml` with `docker compose -p waregos down` (data in the volume is kept; the laptop has no `dc` alias). Only one project at a time can use the network `10.89.10.0/24`, and `stop` is not enough because the network remains. The symptom is `Pool overlaps with other one on this address space` in step 2.

The branch you switch to must contain the drill code (`compose.yaml`, `bootstrap-roles.sql` and the `scripts/` used below). This is normally `main`.

```powershell
cd D:\Kuroya\Project\waregos
git switch main; git pull --ff-only   # or the branch that contains the drill code, see above

$env:API_IMAGE_TAG = '<sha-penuh-dari-.env-VPS>'
$env:POSTGRES_TAG  = (Get-Content deploy/postgres-tag)   # must match POSTGRES_TAG in .env on the VPS
$env:POSTGRES_SUPERUSER_PASSWORD = [guid]::NewGuid().ToString('N')
$env:WAREGOS_OWNER_PASSWORD      = [guid]::NewGuid().ToString('N')
$env:WAREGOS_APP_PASSWORD        = [guid]::NewGuid().ToString('N')
$env:JWT_SECRET    = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
$env:CORS_ORIGINS  = 'http://localhost:3000'
$env:CLOUDFLARED_TAG = 'tidak-dipakai'   # compose requires a value; cloudflared is not started

$drillDir = 'D:\Waregos-Backup\drill'
New-Item -ItemType Directory -Force $drillDir | Out-Null
function drill { docker compose -p waregos-drill -f deploy/compose.yaml --env-file deploy/.env.example @args }
# Secrets are typed without being shown; their values still exist only in this session.
function Read-Secret($prompt) { [Net.NetworkCredential]::new('', (Read-Host $prompt -AsSecureString)).Password }
```

Replace `<sha-penuh-dari-.env-VPS>` with the full SHA from `.env` on the VPS.

`--env-file deploy/.env.example` is deliberate: every variable in use is already set in the session, and session values always take precedence over the file. Without `--env-file`, compose silently reads `deploy/.env` if it exists.

## 1. Fetch the latest backup from R2

```powershell
$env:R2_ENDPOINT          = Read-Host 'R2 endpoint'
$env:R2_BUCKET            = Read-Host 'R2 bucket'
$env:R2_ACCESS_KEY_ID     = Read-Host 'R2 access key ID (token laptop)'
$env:R2_SECRET_ACCESS_KEY = Read-Secret 'R2 secret (token laptop)'
.\scripts\pull-latest-backup.ps1
Remove-Item Env:R2_*
$backup = Get-ChildItem D:\Waregos-Backup\r2\waregos-*.dump.age | Sort-Object Name -Descending | Select-Object -First 1
$backup.Name
```

- A warning that the backup is more than 8 hours old (`berumur ... jam`) during a production drill means backups on the VPS have stopped. Stop the drill and check healthchecks and `journalctl -u waregos-backup.service` on the VPS.
- Write down the file name: its time (UTC) is the point in time being restored.

## 2. Empty database and roles

```powershell
drill up -d db
drill ps db        # wait for STATUS (healthy)
drill cp deploy/sql/bootstrap-roles.sql db:/tmp/bootstrap.sql
drill exec db psql -U postgres -d waregos -v ON_ERROR_STOP=1 -f /tmp/bootstrap.sql
drill exec db rm /tmp/bootstrap.sql
drill exec db psql -U postgres -d waregos -c "ALTER ROLE waregos_owner PASSWORD '$env:WAREGOS_OWNER_PASSWORD'"
drill exec db psql -U postgres -d waregos -c "ALTER ROLE waregos_app PASSWORD '$env:WAREGOS_APP_PASSWORD'"
```

The bootstrap must finish without `ERROR`.

## 3. Decrypt and restore as `waregos_owner`

The prompt asks for the path to the private `age` key.

```powershell
$kunci = Read-Host 'Path file kunci privat age'
$env:PGUSER = 'waregos_owner'; $env:PGPASSWORD = $env:WAREGOS_OWNER_PASSWORD
drill --profile ops run --rm --no-deps -e PGUSER -e PGPASSWORD `
  -v "$($backup.FullName):/in/backup.age:ro" -v "${kunci}:/in/kunci.txt:ro" `
  --entrypoint sh backup -c 'age -d -i /in/kunci.txt -o /work/db.dump /in/backup.age && pg_restore --list /work/db.dump | wc -l && pg_restore --no-owner --no-acl -d waregos /work/db.dump; echo pg_restore exit $?'
Remove-Item Env:PGUSER, Env:PGPASSWORD
```

The correct result, in order:

1. One number: the line count of the dump's table of contents (reference: **109** with 14 migrations, **117** in the backup of 23 December 2026 with 15).
2. Exactly **one** error: `schema "public" already exists`, then `errors ignored on restore: 1`.
3. `pg_restore exit 1` (caused by the error above).

If `age` fails (`no identity matched`), the key is wrong or damaged. **This is a serious finding**: stop and record it. Any other `pg_restore` error means the drill has failed.

## 4. Migration status

```powershell
drill --profile ops run --rm migrate /app/node_modules/.bin/prisma migrate status --schema prisma/schema.prisma
```

Expected: `Datasource "db": PostgreSQL database "waregos", schema "public" at "db:5432"`, `<n> migrations found in prisma/migrations` and `Database schema is up to date!`, where `<n>` is the number of folders in `packages/database/prisma/migrations` at that SHA.

## 5. Row counts per table

```powershell
drill cp scripts/row-counts.sql db:/tmp/row-counts.sql
drill exec db psql -U postgres -d waregos -X -A -F ' ' -t -f /tmp/row-counts.sql | Tee-Object "$drillDir\$($backup.BaseName)-laptop.txt"
```

For comparison, Raditya runs this **on the VPS** as soon as possible (bash, from `/srv/waregos`; the `dc` alias may not exist in the VPS shell, so use the full command):

```sh
docker compose -f repo/deploy/compose.yaml --env-file .env exec -T db psql -U postgres -d waregos -X -A -F ' ' -t < repo/scripts/row-counts.sql
```

The drill passes this step if:

- The list of tables is identical.
- `users` > 0, and `_prisma_migrations` equals `<n>` from step 4.
- Each table on the laptop has **no more rows** than on the VPS, and the difference is plausible for shop activity since the time in the backup's file name (transactions, `stock_movements`, `activity_logs` and so on). Tables that have not changed since the backup (for example `units`, or `categories` while the catalog is quiet) must be identical.

When testing with the test bucket, compare against the database the test dump came from.

## 6. API on top of the restored database

```powershell
drill up -d api
drill ps api       # wait for STATUS (healthy); /health runs SELECT 1 as waregos_app
drill cp scripts/restore-drill-login.js api:/tmp/login.js
$env:DRILL_USERNAME = Read-Host 'Username admin'
$env:DRILL_PASSWORD = Read-Secret 'Password admin'
drill exec -e DRILL_USERNAME -e DRILL_PASSWORD api node /tmp/login.js
Remove-Item Env:DRILL_USERNAME, Env:DRILL_PASSWORD
```

Expected: `OK login: <username> (ADMIN), /api/auth/me HTTP 200`. This proves that password hashes, JWT and data reads work with the production image. `api` has no port on the host (ADR 0008), so the login runs inside the container.

## 7. Clean up

```powershell
drill down -v                       # -v: deletes the volume holding a copy of production data
docker volume ls -q | Select-String waregos-drill   # must be empty
Remove-Item $backup.FullName        # encrypted file; the original stays in R2
```

Then **close the PowerShell window** so that all session variables are gone.

## 8. Record it in `docs/history.md`

One section per drill, without server details, bucket names or account IDs:

```markdown
## 2026-MM-DD: Restore drill (passed | FAILED)

- Backup: `waregos-YYYYMMDD-HHMMSSZ.dump.age` (<size> bytes, <n> hours old when fetched).
- Image: API and backup `<short sha>`, Postgres `<POSTGRES_TAG>`.
- Restore as `waregos_owner`: <lines> TOC lines, one expected error.
- `prisma migrate status`: <n> migrations, up to date.
- Row counts: <n> tables, laptop <= VPS, largest difference <table> (+<n>, activity since the backup).
- Admin login through the API: OK.
- Total time: <n> minutes. Notes: <anything that differed from this runbook; update the runbook too>.
```

Record failed drills too, together with the ticket for the fix.
