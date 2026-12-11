# 12 — API live on `api.waregos.com`

Status: resolved
Type: task
Blocked by: 11, 02, `.scratch/api-hardening/` 03
Stage: 4
Schedule: 2026-12-11
ADR: 0006, 0008
Host: Nevacloud Nevalite 1GB (1 vCPU, 1 GB RAM + 2 GB swap, 20 GB NVMe), Waregos only. ADR 0005 revision 2026-12-02.

## Steps

1. `docker compose up -d api cloudflared`.
2. `GET https://api.waregos.com/health` OK; log in, list products.
3. ADR 0008 proof 2: one request with a spoofed `X-Forwarded-For` through the tunnel, raw header and `request.ip` logged **temporarily** (test image from a branch; logging removed before merge). `request.ip` must be the real client IP. If not: stop, open the `getClientIp` + `CF-Connecting-IP` fallback.
4. ADR 0008 proof 3: login rate limit with spoofed `X-Forwarded-For`, attempt 6 → 429.
5. `scripts/security-suite.ps1` against `https://api.waregos.com`.
6. UptimeRobot: monitor `https://api.waregos.com/health`.

## Acceptance

- [x] All steps pass; results in `docs/history.md`.
- [x] Production runs an image built from `main`.
- [x] Memory with the full stack up (`db`, `api`, `cloudflared`) added to the ticket 10 baseline: `docker stats --no-stream` and `free -m`.

## Comments
- 2026-12-02: jalan di host baru (Nevalite 1GB). Tambah baseline memori dengan stack lengkap.
- 2026-12-11: selesai (D7). Wizard di luar repo, laporan di `/srv/waregos/vm12-hasil.txt`, 13/13 lulus.
  - Repo dan image tetap `712a98144b1ba61ba8f0682c70dd129221a5f535` (sama sejak VM-10), `CLOUDFLARED_TAG`
    2026.12.0. Data dari VM-11 utuh (14 tabel, users 1). `CORS_ORIGINS` berisi `https://app.waregos.com` dan
    `https://waregos.pages.dev`. Token tunnel diisi ke `.env` server (0600). `api` healthy, health dari dalam
    container `ok` / `database connected`. `cloudflared` mendaftarkan 4 koneksi (protocol quic).
    `GET https://api.waregos.com/health` dari server: 200.
  - Verifikasi ADR 0008: `dc config` tanpa port, `docker ps` tanpa port yang dipetakan ke host, 0 aturan DNAT
    di chain `DOCKER`. Listener host hanya tcp 22 publik (sshd) dan 53 tcp/udp lokal (systemd-resolve);
    tidak ada 3001 atau 5432. Network internal hanya berisi `waregos-api-1`, `waregos-cloudflared-1`,
    `waregos-db-1`. UFW aktif, hanya OpenSSH.
  - **Bukti 2 lewat audit log, bukan logging sementara dari image branch.** Login admin dikirim dengan
    `X-Forwarded-For` palsu 6.6.6.6; baris LOGIN terbaru di audit log (09:40:30 UTC, IPv4) mencatat
    `request.ip` yang cocok dengan IP laptop menurut `/cdn-cgi/trace`. Alasan: produksi tetap menjalankan
    image dari `main` (Acceptance), dan `request.ip` yang dites adalah nilai yang sama yang dipakai rate
    limit dan audit log. Header mentah tidak dilihat. Hasil: `request.ip` = IP klien asli, fallback
    `CF-Connecting-IP` tidak perlu dibuka.
  - Bukti 3: 6 login dengan `X-Forwarded-For` palsu yang berbeda-beda, percobaan 1-5 = 401, ke-6 = 429.
  - Pengganti `scripts/security-suite.ps1` (tidak ada di repo, tidak dijalankan): `scripts/uji-api-produksi.ps1`
    dari laptop (PowerShell 5.1, run final 09:38Z), 22/22 lulus. Isinya: `/health` 200 lewat HTTPS dengan
    `server: cloudflare`; header `X-Content-Type-Options: nosniff`, `X-Frame-Options`,
    `Strict-Transport-Security`, tanpa `X-Powered-By`; preflight CORS dari `app.waregos.com` diizinkan,
    origin asing tidak; `/api/products` dan `/api/users` tanpa token 401, token palsu 401, body 70 KiB 413,
    route asing 404; scan port dari luar hanya 22 terbuka (80, 443, 2000, 3000, 3001, 5432, 7844, 8080
    tertutup); bukti 3 di atas; login admin 200 (09:40:27Z) dengan CORS di respons, `/api/auth/me` 200 role
    ADMIN, daftar produk 200 (18 produk).
  - UptimeRobot: monitor HTTP(s) `https://api.waregos.com/health`, interval 5 menit, cek dari Eropa, Up.
    Uji alarm: `api` di-stop 09:46:13Z (`/health` lewat Cloudflare 502), email DOWN diterima (dikonfirmasi
    09:52:31Z), `api` start lagi 09:52:44Z (`/health` 200), email UP diterima.
  - Memori stack lengkap (idle): `cloudflared` 15,77 / 64 MiB (24,65%), `api` 37,23 / 256 MiB (14,54%),
    `db` 30,73 / 384 MiB (8,00%). `free -m`: total 961, used 479, free 103, buff/cache 541, available 481;
    swap 168 / 2047 MiB. Baseline tiket 10 (`db` saja): used 478, swap 5. Swap 156 MiB setelah VM-11, jadi
    tidak naik berarti. Host 49%, di bawah aturan upgrade 70%. Disk `/` 35%.
  - Kejadian: password admin produksi lupa, di-reset di VPS sebelum login uji (hash bcrypt baru lewat
    `bcryptjs` di container `api`, `token_version` +1). Supabase lama tidak diubah. Password baru di password
    manager.
  - Kejadian: versi pertama skrip laptop gagal di PowerShell 5.1, karena .NET Framework menolak GET yang
    membawa body kosong. Dibetulkan sebelum run final.
  - Catatan: `cloudflared` memberi satu peringatan "failed to sufficiently increase receive buffer size"
    (buffer UDP QUIC: semula 208 kiB, diminta 7168 kiB, dapat 416 kiB). Koneksi tidak terganggu. Opsional nanti:
    naikkan `net.core.rmem_max` lewat sysctl; tidak wajib.
