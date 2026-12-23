# deploy/

Stack produksi Waregos di VPS: Postgres, API, Cloudflare Tunnel (ADR 0006, 0007, 0008).
Semua langkah di sini dijalankan Raditya dengan tangan. Tidak ada deploy otomatis.

## Isi

| File | Fungsi |
|---|---|
| `compose.yaml` | Service `db`, `api`, `cloudflared`, serta `migrate` dan `backup` (profile `ops`) |
| `.env.example` | Semua variabel, tanpa rahasia |
| `sql/bootstrap-roles.sql` | Role `waregos_owner`, `waregos_app`, `waregos_backup`, tanpa password |
| `postgres-tag` | Tag image Postgres untuk base image backup. Harus sama dengan `POSTGRES_TAG` di `.env` |
| `backup/` | Image dan skrip job backup (ADR 0007) |
| `systemd/` | Timer host: backup tiap 6 jam, cek disk harian |

## Tata letak di VPS

```
/srv/waregos/
  .env        # rahasia, chmod 600, dari deploy/.env.example
  diskcheck.env  # HC_DISK_URL saja, chmod 600 (bagian "Cek disk")
  repo/       # clone read-only, di-checkout ke SHA yang sama dengan API_IMAGE_TAG
```

`/srv/waregos` harus mode 0755: service cek disk jalan sebagai user dinamis dan perlu membaca script di `repo/`. Rahasia tetap aman karena `.env` dan `diskcheck.env` masing-masing 0600.

Semua perintah dijalankan dari `/srv/waregos`. Singkatnya:

```sh
alias dc='docker compose -f repo/deploy/compose.yaml --env-file .env'
```

## Pertama kali (database kosong)

```sh
dc up -d db
dc cp repo/deploy/sql/bootstrap-roles.sql db:/tmp/bootstrap.sql
dc exec db psql -U postgres -d waregos -v ON_ERROR_STOP=1 -f /tmp/bootstrap.sql
dc exec db rm /tmp/bootstrap.sql
dc exec db psql -U postgres -d waregos   # lalu:
#   \password waregos_owner
#   \password waregos_app
#   \password waregos_backup
# Isinya harus sama persis dengan .env.
```

**Jalankan `\password` satu per paste** (berlaku di VPS dan laptop): paste satu baris, isi dan ulangi
password-nya, baru lanjut ke baris berikutnya. Kalau beberapa baris di-paste sekaligus, baris
berikutnya terbaca sebagai password. Gejalanya: restore tetap jalan (socket lokal tanpa password),
tapi `migrate` gagal dengan `P1000`. Perbaikannya: ulangi ketiga `\password`.

Lalu salah satu:

- **Data dari dump** (tiket 11): restore **sebagai `waregos_owner`**, bukan `postgres`.
  Error yang boleh muncul hanya satu: `schema "public" already exists`. Error lain berarti restore gagal.
  Dump sudah membawa `_prisma_migrations`, jadi `migrate` setelahnya harus melapor tidak ada yang perlu diterapkan.
- **Database baru tanpa data**: `dc --profile ops run --rm migrate`.

Seed **tidak pernah** dijalankan di VPS.

Lalu `dc up -d api` (dan `cloudflared` setelah tunnel siap).

## Rilis

File migrasi ada di dalam image API, jadi image baru harus sudah ditarik sebelum `migrate`. Dengan tag
lama, `migrate` memakai image lama dan tidak melihat migrasi baru.

1. Backup manual: `dc --profile ops run --rm --no-deps backup`.
2. `git -C repo fetch && git -C repo checkout <sha>`.
3. Di `.env`, ubah `API_IMAGE_TAG` ke SHA baru dan simpan SHA lama sebagai komentar.
4. `dc pull`.
5. Kalau rilis membawa migrasi: `dc --profile ops run --rm migrate`. Baca baris `Datasource`: harus `db:5432`.
6. `dc up -d`.

## Backup (ADR 0007)

Tiap 6 jam timer systemd di host menjalankan service `backup`: `pg_dump` sebagai `waregos_backup`
ke tmpfs, cek daftar isi dump, enkripsi `age`, unggah ke R2, cek ukuran di R2, lalu ping
healthchecks.io (`/fail` kalau ada langkah yang gagal). Tidak ada salinan di VPS. Image-nya
`ghcr.io/raditxt/waregos-backup:<API_IMAGE_TAG>`, dibangun workflow `images` bersama image API.

Isi variabel bagian "Backup" di `.env` dulu (tiket 09). Backup manual:

```sh
dc --profile ops run --rm --no-deps backup
# berhasil: "OK: waregos-<waktu>.dump.age (<n> byte, ...)" dan exit 0
```

Saat enkripsi, dump plaintext dan salinan `.age`-nya ada bersamaan di tmpfs `/work`, dan tmpfs
dihitung ke `mem_limit` 128m. Uji VM-10b (data dummy setara satu tahun, dump 16 MB) mencapai
puncak sekitar 100 MiB dari 128. Kalau dump produksi lewat 10 MB, naikkan limit `backup` ke 192m
(bersama `memswap_limit`) dan tmpfs `/work` ke 96m lewat commit. Jangan diperketat (ADR 0006).

Pasang timer (sekali):

```sh
sudo install -m 0644 repo/deploy/systemd/waregos-backup.service repo/deploy/systemd/waregos-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now waregos-backup.timer
systemctl list-timers waregos-backup.timer   # jadwal berikutnya
journalctl -u waregos-backup.service -n 50   # log run terakhir
```

Uji jalur alarm sekali (harus ada email dari healthchecks), lalu kembalikan. Jalankan sebelum timer
dinyalakan atau di antara dua slot, supaya hitungan run terjadwal berturut-turut tidak rusak:

```sh
dc --profile ops run --rm --no-deps -T -e PGPASSWORD=salah-uji-alarm backup   # harus GAGAL di "koneksi database", email DOWN
sudo systemctl start waregos-backup.service                                   # run normal, check hijau lagi, email UP
```

Setelah unit di `repo/deploy/systemd/` berubah, ulangi `install` dan `daemon-reload`.

Membuktikan backup bisa dipulihkan (sebelum cutover, tiap bulan, setelah naik versi major
Postgres): `docs/restore-drill.md`, dijalankan di laptop.

Naik versi minor Postgres: backup manual dulu, ubah `deploy/postgres-tag` lewat commit (image
backup ikut dibangun ulang), lalu samakan `POSTGRES_TAG` di `.env` dan `dc up -d db`. Log tiap
backup mencatat versi `pg_dump` dan server, jadi selisihnya terlihat.

## Cek disk (ADR 0006)

Timer systemd harian menjalankan `systemd/waregos-diskcheck.sh` di host (bukan container): cek
`/` dan `/var/lib/docker` (sekali saja kalau satu filesystem). Di atas 80% → ping `/fail` ke check
`waregos-disk` di healthchecks.io dengan angkanya; selain itu ping sukses. Service jalan sebagai
user dinamis tanpa root dan tanpa grup docker. Memori dan swap belum dicek.

URL ping disimpan terpisah dari `.env`, karena systemd tidak membaca format `.env` Compose:

```sh
sudo install -m 0600 /dev/null /srv/waregos/diskcheck.env
sudo nano /srv/waregos/diskcheck.env   # isi: HC_DISK_URL=https://hc-ping.com/<uuid>  (tanpa / di akhir)
```

Pasang timer (sekali):

```sh
sudo install -m 0644 repo/deploy/systemd/waregos-diskcheck.service repo/deploy/systemd/waregos-diskcheck.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl start waregos-diskcheck.service   # run pertama; cek dashboard healthchecks hijau
journalctl -u waregos-diskcheck.service -n 20    # "OK <= 80%: / <n>% (...)"
sudo systemctl enable --now waregos-diskcheck.timer
systemctl list-timers waregos-diskcheck.timer
```

Uji jalur alarm sekali (harus ada email dari healthchecks), lalu kembalikan:

```sh
sudo systemd-run --wait --pipe -p DynamicUser=yes -p EnvironmentFile=/srv/waregos/diskcheck.env \
  -E DISK_THRESHOLD=1 /bin/sh /srv/waregos/repo/deploy/systemd/waregos-diskcheck.sh
sudo systemctl start waregos-diskcheck.service   # ping sukses lagi, check kembali hijau
```

## Rollback

- Migrasi dibuat **kompatibel dengan image sebelumnya** (expand/contract), jadi rollback = kembalikan
  `API_IMAGE_TAG` lama, `git -C repo checkout <sha-lama>`, lalu `dc pull && dc up -d`.
- Kalau migrasi tidak bisa dibuat kompatibel, backup manual di langkah 1 wajib dan **rollback = restore**.

## Cek setelah mengubah `compose.yaml` (ADR 0008)

Docker menulis aturan iptables sendiri dan melewati UFW, jadi cek langsung:

```sh
dc config | grep -n 'published' || echo "tidak ada port"   # harus: tidak ada port
ss -tlnp | grep -E ':3001|:5432' || echo "aman"              # harus: aman
docker network inspect waregos_internal --format '{{range .Containers}}{{.Name}} {{end}}'
```

Network `internal` hanya boleh berisi `db`, `api`, `backup`, dan `cloudflared`. Container
`backup` hanya muncul selama backup berjalan.
Subnetnya `10.89.10.0/24`. Kalau subnet diubah, `TRUST_PROXY_CIDRS` ikut diubah.

Cek dari luar ada di `scripts/uji-api-produksi.ps1`, dijalankan di laptop: health, header keamanan,
CORS, scan port, rate limit login dengan `X-Forwarded-For` palsu, dan login.

## Uji di laptop

Pakai `deploy/.env.local` (tidak di-commit) dan image yang dibangun dari `main` di GHCR.
Paketnya publik, jadi tidak perlu `docker login`.

### Override port (khusus laptop)

`compose.yaml` sengaja tidak membuka port (ADR 0008). Supaya web lokal bisa login, buka port API
lewat file terpisah **di luar repo**, `$HOME\waregos-laptop.yaml`:

```yaml
services:
  api:
    ports: ["127.0.0.1:3001:3001"]
```

- Web lokal (`npm run dev --workspace apps/web`) memanggil `http://localhost:3001/api`, yaitu default
  `NEXT_PUBLIC_API_URL`. Matikan dulu API dev kalau sedang memakai port 3001.
- Isi `CORS_ORIGINS=http://localhost:3000` di `.env.local`.
- **Jangan pernah dipakai di VPS** (ADR 0008).

### Menyalakan stack

Di PowerShell, dari root repo:

```powershell
function dc { docker compose -f deploy/compose.yaml -f $HOME\waregos-laptop.yaml --env-file deploy/.env.local @args }
$sha = git rev-parse origin/main   # setelah git fetch; workflow `images` untuk commit ini harus sudah hijau
docker pull "ghcr.io/raditxt/waregos-api:$sha"
docker pull "ghcr.io/raditxt/waregos-backup:$sha"
# di .env.local: API_IMAGE_TAG=<sha penuh>
dc up -d db
```

Alternatif, build lokal (misalnya untuk menguji perubahan yang belum di `main`):

```powershell
docker build -f apps/api/Dockerfile -t ghcr.io/raditxt/waregos-api:local .
docker build -f deploy/backup/Dockerfile --build-arg POSTGRES_TAG=$(Get-Content deploy/postgres-tag) -t ghcr.io/raditxt/waregos-backup:local deploy/backup
# di .env.local: API_IMAGE_TAG=local
dc up -d db
```

**Jangan pipe ke `dc`** (`Get-Content x | dc exec -T ...` atau `<`): stdin tidak diteruskan
ke fungsi PowerShell dan perintahnya menggantung. Salin file ke container dengan `dc cp`,
lalu jalankan dengan `-f` (bootstrap) atau path file di container (restore).

Bootstrap role dan password sama seperti bagian "Pertama kali", dengan path `deploy/sql/bootstrap-roles.sql`.

Login lokal butuh user, jadi restore freeze dump. Database hasil `migrate` saja tidak punya akun,
karena seed tidak dijalankan.

Restore dump yang sudah didekripsi, **sebagai `waregos_owner`**:

```powershell
dc cp <dump-plaintext> db:/tmp/restore.dump
dc exec db pg_restore -U waregos_owner -d waregos --no-owner --no-acl /tmp/restore.dump
# Harus tepat satu error: schema "public" already exists
dc exec db rm /tmp/restore.dump
Remove-Item <dump-plaintext>   # plaintext jangan tertinggal di laptop
dc --profile ops run --rm migrate   # harus: no pending migrations
dc up -d api
```

Cek dengan `dc ps` (status `api` harus `healthy`). Lalu jalankan web lokal dan login di
`http://localhost:3000`:

```powershell
npm run dev --workspace apps/web
```

### Backup di laptop

Image backup memakai tag yang sama dengan API (`API_IMAGE_TAG`). Isi variabel "Backup" di
`.env.local` dengan **bucket R2 uji** dan **check healthchecks uji** (tiket 09):

```powershell
dc --profile ops run --rm --no-deps backup
```

### Beres-beres

Hentikan web lokal (Ctrl+C), lalu hapus container, network, dan volume database:

```powershell
dc down -v   # -v: hapus volume berisi salinan data produksi. Khusus laptop, jangan di VPS.
```

