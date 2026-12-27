# 03 — Triage Dependabot critical/high alerts in the API runtime

Status: resolved
Type: task
Blocked by: —
Gate: before API live (vps-migration 12)
Estimate: 0.5 h
Branch: shared with vps-migration 02 and api-hardening 01/02

## What

- List open Dependabot alerts with severity critical or high (read-only, e.g. `gh api` on the alerts endpoint).
- Keep only packages that end up in the **API runtime** (production dependencies of `apps/api` and the `@waregos/*` packages bundled into it). Alerts only in `apps/web` (static export) or dev tooling are out of scope here; note them for `chore/deps`.
- For each in-scope alert: fixed by a non-breaking update → fix in this branch as its own commit; not fixable without a breaking change → write it down with the reason and the exposure.
- Never `npm audit fix --force`.

## Acceptance

- [x] Triage table in Comments: package, severity, runtime or not, action.
- [x] No open critical/high alert left in the API runtime without a written reason.
- [x] `npm run typecheck -w @waregos/api` passes; the API image still builds and its smoke test passes.

## Comments

- 2026-11-17 (agent): triage dari `gh api .../dependabot/alerts?state=open` (baca saja).
  71 alert terbuka: 10 critical, 23 high, 29 medium, 9 low. Yang critical/high menyangkut
  8 paket. "Runtime API" dicek dengan
  `npm ls <paket> --all --omit=dev -w @waregos/api -w @waregos/database -w @waregos/types -w @waregos/utils`.

  | Paket (terpasang) | Severity | Runtime API? | Tindakan |
  |---|---|---|---|
  | `zod` 3.25.76 | high (GHSA-mrhx-c7xc-m3w5) | **ya**, dependensi langsung | Tidak bisa diperbaiki tanpa breaking: patch hanya di 4.6.6, 3.25.76 sudah 3.x terakhir. Dimitigasi, lihat di bawah. Migrasi Zod 4 = `chore/deps` langkah 5. |
  | `deepmerge-ts` 7.1.5 | high (GHSA-ggr8-5vv4-36mx) | **ya**, lewat `prisma` CLI → `@prisma/config` | Tidak bisa diperbaiki tanpa breaking: patch di 8.0.0, `@prisma/config` 6.19.3 (6.x terakhir) mengunci 7.1.5. Tidak terpapar, lihat di bawah. Hilang saat naik Prisma 7. |
  | `next` 16.2.9 | 10 critical, 12 high | tidak (web) | `chore/deps` langkah 4 (≥ 16.4.1). Semua advisory menyerang server Next (Image Optimization, Server Actions, `use cache`, middleware); produksi hanya static export di Cloudflare Pages. |
  | `sharp` 0.34.5 | 3 high | tidak (lewat `next`) | Ikut upgrade Next. Optimasi gambar tidak dipakai (`images.unoptimized`). |
  | `postcss` 8.4.31 | 2 high | tidak (salinan di dalam `next`; build saja) | Ikut upgrade Next. Salinan root sudah 8.5.30. |
  | `body-parser` 2.3.0 | high | tidak (lewat CLI `shadcn`) | `chore/deps` langkah 1 (pindahkan `shadcn` ke devDependencies), lalu `npm audit fix`. |
  | `systeminformation` 5.33.15 | high | tidak (lewat CLI `shadcn`) | Sama seperti di atas. |
  | `follow-redirects` 1.16.1 | high | tidak (lewat `axios` di web) | `npm audit fix` tanpa `--force` (1.16.2). Hanya dipakai adapter Node milik axios, bukan di browser. |
  | `effect` 3.21.0 *(baru, 30 Nov)* | high (GHSA-7589-6fvf-x4pw) | **ya**, lewat `prisma` CLI → `@prisma/config` | Tidak bisa diperbaiki tanpa breaking: `@prisma/config` 6.19.3 mengunci `effect` tepat 3.21.0. Tidak terpapar: ReDoS di `Schema.TemplateLiteral`, hanya jalan saat `migrate` dijalankan dengan tangan; proses API (`@prisma/client`) tidak memakainya. Hilang saat naik Prisma 7, sama seperti `deepmerge-ts`. |
  | `fast-uri` 3.1.8 / 4.2.2 *(dicatat 30 Nov)* | moderate + low (GHSA-w74x-v6f9-j3xg, GHSA-wjr9-j795-jxcr, GHSA-xhq7-xmqj-769h, GHSA-333x-w4r6-6crp) | **ya**, lewat `fastify` (`@fastify/ajv-compiler`, `fast-json-stringify`) | Di bawah ambang critical/high tiket ini, tapi runtime. Perbaikan non-breaking, lockfile saja (3.1.9 / 4.2.3+) → ikut `chore/deps` 15–21 Des. Paparan kecil: tidak ada route yang memakai `schema:` Fastify (validasi lewat Zod), jadi ajv tidak memvalidasi URI dari request. |

  **`zod`, alasan dan paparan.** Advisory: array besar membuat Zod menumpuk satu issue per
  elemen yang gagal sampai kehabisan memori. `.max()` saja tidak menghentikannya (Zod 3 tetap
  memeriksa semua elemen), jadi mitigasinya adalah `bodyLimit` 64 KiB dari tiket 02. Diukur
  dengan badan terburuk terhadap tiga skema yang punya array (checkout, pembelian, hutang):

  | Ukuran badan | Elemen | Waktu parse | Tambahan heap |
  |---|---|---|---|
  | 64 KiB (batas sekarang) | ± 22–33 ribu | 44–81 ms | 14–19 MB |
  | 1 MiB (bawaan Fastify, sebelum tiket 02) | ± 350–524 ribu | 0,5–1,7 detik | 161–224 MB |

  Ketiga endpoint itu butuh login (pembelian khusus admin); skema login tidak punya array.
  Sisa risiko yang diterima: pengguna yang sudah login bisa mengirim banyak request 64 KiB
  sekaligus (± 19 MB sementara per request, tidak ada rate limit di endpoint itu).

  **`deepmerge-ts`, alasan dan paparan.** Hanya crash kalau diberi objek yang menunjuk ke
  dirinya sendiri. Di image ia hanya dipakai Prisma CLI untuk membaca konfigurasi lokal saat
  `migrate` dijalankan dengan tangan; `@prisma/client` (yang dipakai proses API) tidak
  memakainya, dan JSON dari request tidak bisa membentuk objek seperti itu. Tidak ada jalur
  dari request ke paket ini.

  - Tidak ada perubahan dependensi di tiket ini, jadi tidak ada commit perbaikan terpisah.
    `npm audit fix --force` tidak dijalankan.
  - `npm run typecheck -w @waregos/api` lulus. Image API dibangun dari branch ini (stack
    rehearsal, nama proyek terpisah) dan uji asap di Dockerfile lolos; `/health` 200.

- 2026-11-30 (agent): cek delta sebelum VM-12. API alert Dependabot tidak bisa diakses dari
  sesi ini, jadi dipakai `npm audit --package-lock-only` pada `main` f5de19d (sumber yang sama,
  GitHub Advisory DB). Critical/high baru di luar tabel 17 Nov: hanya `effect` (runtime lewat
  Prisma CLI, tidak terpapar, baris ditambahkan). `fast-uri` (moderate/low, runtime lewat
  Fastify) ikut dicatat. Bukan runtime API, cukup untuk `chore/deps`: `hono` dan
  `@hono/node-server` (lewat `shadcn` → MCP SDK), `minimatch` (lewat `shadcn` → `ts-morph`),
  `esbuild` (low, dev server `tsx`), advisory `next` tambahan (sudah tertutup target ≥ 16.4.6).
  Tidak ada perubahan dependensi. **Gerbang VM-12: lulus.**

- 2026-12-07 (agent): gerbang sebelum D4 / VM-10. API alert Dependabot masih 403 dari sesi
  agent, jadi dipakai `npm audit --package-lock-only` pada `main` eb72a67 (sumber sama, GitHub
  Advisory DB). Isi image dibuktikan dengan menjalankan perintah stage `deps-prod` di
  `apps/api/Dockerfile` apa adanya (`npm ci --omit=dev` untuk api, database, types, utils +
  root) di folder kosong: `next`, `cross-spawn`, `sharp`, `shadcn` tidak terpasang sama sekali.
  `npm audit --omit=dev` pada pohon itu: **0 critical**, 5 high, 2 moderate (semua sudah di
  tabel 17 Nov, kecuali `ajv` moderate lewat Fastify, di bawah ambang tiket ini).

  | Paket (terpasang) | Advisory critical | Masuk image API? | Tindakan |
  |---|---|---|---|
  | `next` 16.2.9 | GHSA-p293-qw3h-jr36, GHSA-2xp9-vwfh-vxw4, GHSA-vcvr-r3jv-pc5j, GHSA-2464-fhr4-w9xw, GHSA-673q-mjm6-r5xr (semua RCE di server Next: Image Optimization, `next/og`, `use cache`, server Windows) | **tidak** (hanya `apps/web`; Dockerfile hanya menyalin `apps/web/package.json`, `.dockerignore` membuang isi `apps/web`) | `chore/deps` langkah 4, target sekarang **≥ 16.4.5** (audit menyarankan 16.5.0). Produksi web = static export di Cloudflare Pages, tidak ada server Next. |
  | `cross-spawn` 7.0.6 | GHSA-ghv9-86vm-4v8m (command injection saat spawn file batch di Windows) | **tidak** (lewat `eslint` dan `shadcn` di `apps/web`, dev tooling) | `chore/deps` langkah 1 lalu `npm audit fix` (7.1.x, non-breaking). Hanya laptop dev Windows yang relevan. |

  10 alert critical di GitHub (dicek Raditya di tab Security, filter `is:open severity:critical`)
  = 5 advisory `next` di atas x 2 manifest: `package-lock.json` (#38, #39, #41, #49, #50) dan
  `apps/web/package.json` (#11, #12, #13, #20, #21). Semuanya paket `next`. Tag "Runtime
  dependency" di GitHub artinya bukan devDependency `apps/web`, bukan berarti masuk image API.
  `cross-spawn` critical hanya muncul di `npm audit`, tidak di daftar critical GitHub.
  Tidak ada perubahan dependensi. **Gerbang D4 / VM-10: lulus, D4 boleh jalan.**

- 2026-12-08 (agent): `next` dinaikkan ke 16.4.6 di branch `chore/upgrade-next-16.4.6` (lihat
  `.scratch/v1-polish/issues/05-chore-deps.md`). `npm audit --package-lock-only`: `next`, `sharp`,
  `postcss` tidak lagi muncul; critical tersisa hanya `cross-spawn` (dev tooling). Setelah merge ke
  `main`, 10 alert critical `next` di tab Security seharusnya tertutup otomatis.

- 2026-12-15 (agent): gerbang sebelum D10 / VM-14 (cutover). Tab Security: 25 alert terbuka
  (7 high, 12 moderate, 6 low), 0 critical. API alert Dependabot masih 403 dari sesi agent, jadi
  dipakai `npm audit --package-lock-only` pada `main` 5fbecd8. Isi image dibuktikan seperti
  7 Des: perintah stage `deps-prod` di `apps/api/Dockerfile` dijalankan apa adanya di folder
  kosong, untuk `main` 5fbecd8 dan untuk 712a981 (image yang jalan di produksi). Kedua pohon
  identik (329 paket, versi sama), jadi hasil di bawah berlaku untuk image produksi.

  | Paket (terpasang) | Advisory high | Masuk image API? | Tindakan |
  |---|---|---|---|
  | `zod` 3.25.76 | GHSA-mrhx-c7xc-m3w5 | **ya**, dependensi langsung | Sudah diterima 17 Nov (alasan dan pengukuran di atas). Diukur ulang di 5fbecd8, badan terburuk 64 KiB: ± 22–33 ribu elemen, 34–95 ms, heap ± 6–11 MB, semua endpoint ber-array butuh login. Migrasi Zod 4 (PR #33) tetap `chore/deps` langkah 5. |
  | `effect` 3.21.0 | GHSA-7589-6fvf-x4pw | **ya**, lewat `prisma` CLI → `@prisma/config` | Sudah diterima 30 Nov. Hanya dipakai service `migrate` (one-shot, baca skema lokal), bukan proses API. Hilang saat naik Prisma 7. |
  | `deepmerge-ts` 7.1.5 | GHSA-ggr8-5vv4-36mx | **ya**, lewat `prisma` CLI → `@prisma/config` | Sudah diterima 17 Nov, sama seperti `effect`. |
  | `body-parser` 2.3.0 | GHSA-27r3-jxmh-p828 | tidak (lewat CLI `shadcn`) | `chore/deps` (PR #31). |
  | `follow-redirects` 1.16.1 | GHSA-mrwp-f3q8-3g9p | tidak (lewat `axios` di web) | `chore/deps` (PR #6). |
  | `systeminformation` 5.33.15 | GHSA-3f7j-7jwc-fxfj | tidak (lewat CLI `shadcn`) | `chore/deps` (PR #8). |

  6 advisory high di lockfile. 7 alert high di GitHub (dicek Raditya di tab Security, filter
  `is:open severity:high,critical`) = 6 itu + `zod` dihitung dua kali: `zod` #51
  (`package-lock.json`) dan #1 (`apps/api/package.json`), `effect` #74, `deepmerge-ts` #37,
  `follow-redirects` #63, `systeminformation` #62, `body-parser` #52. 0 critical.
  Tidak ada advisory baru di image API sejak 30 Nov; versi ketiga paket tidak berubah.
  Tidak ada perubahan dependensi, image tidak perlu di-build ulang.
  **Gerbang D10 / VM-14: lulus, cutover boleh jalan.**

- 2026-12-26 (agent): `chore/deps` (D15) dikerjakan di laptop, branch `chore/deps` dan `chore/zod-4` (Zod 4 dan catatan ini). **Belum di-merge**:
  dijadwalkan setelah paralel run (12 Jan 2027). API alert Dependabot sekarang bisa dibaca dari sesi agent.

  | `npm audit` | critical | high | moderate | low |
  |---|---|---|---|---|
  | `main` 51c7921 | 0 | 12 | 14 | 1 |
  | setelah `shadcn` ke dev, override `fast-uri`, `npm audit fix` | 0 | 5 | 0 | 1 |
  | setelah Zod 4 | 0 | 4 | 0 | 1 |

  4 high yang tersisa = 2 advisory (`effect`, `deepmerge-ts`) + 2 paket induknya (`@prisma/config`, `prisma`).
  Di GitHub: 9 alert high terbuka sekarang; seharusnya tinggal 2 (#74, #37) setelah merge ke `main`.

  | Paket | Keputusan |
  |---|---|
  | `body-parser`, `hono`, `@hono/node-server` | Hilang dari lockfile: `shadcn` 4.24.1 tidak lagi memakai MCP SDK lama. |
  | `systeminformation` 5.33.41, `follow-redirects` 1.16.3, `axios` 1.23.0, `es-toolkit` 1.54.0, `semver`, `minimatch`, `postcss-selector-parser` | Diperbaiki lewat `npm audit fix` tanpa `--force`. PR #59 dan #60 tidak perlu di-merge. |
  | `fast-uri` 3.1.9 / 4.2.4 | Diperbaiki; override 3.x dinaikkan ke 3.1.9. |
  | `zod` 4.6.7 | Diperbaiki. Diukur: 32.000 elemen rusak ditolak dalam 0,1 ms dengan 1 issue (Zod 3: 34–95 ms). |
  | `effect` 3.21.0 | **Diterima**, alasan 30 Nov tetap berlaku (hanya Prisma CLI, bukan proses API). **Koreksi: Prisma 7 belum menutupnya**, lihat di bawah. |
  | `deepmerge-ts` 7.1.5 | **Diterima**, alasan 17 Nov tetap berlaku. Tertutup oleh Prisma 7 (8.0.2). |
  | `esbuild` 0.27.7 (low) | **Diterima**: lewat `tsup` 8, advisory hanya menyangkut dev server esbuild yang tidak kita pakai. Butuh `tsup` 9 (major). |

  **Rencana Prisma 7** (branch sendiri, setelah v1; alert `zod` tidak ada hubungannya dengan Prisma):

  - Prisma 7.10.1 mengunci `effect` 3.20.0, padahal patch-nya 3.22.1. Jadi hanya `deepmerge-ts` yang tertutup.
    Pilihan untuk `effect`: tunggu rilis 7.x berikutnya, atau override `effect` ke 3.22.1 (belum dicoba).
    Cek ulang `npm view @prisma/config dependencies` sebelum mulai. Prisma 8 baru rilis, jangan dulu.
  - Perubahan wajib (panduan upgrade resmi Prisma): driver adapter `@prisma/adapter-pg` di
    `apps/api/src/plugins/prisma.ts` dan `seed.ts`; `url`/`directUrl` pindah ke `prisma.config.ts`
    (nilai `DIRECT_URL` menjadi `datasource.url` untuk CLI); env dimuat sendiri dengan `dotenv`;
    `prisma generate` dan seed tidak lagi otomatis.
  - Harus dibuktikan dulu: Prisma 7 berbentuk ESM, sedangkan API dibundel CJS oleh `tsup`. Panduan tidak
    menyebut CJS. Generator `prisma-client` juga memindahkan client dari `node_modules` (Dockerfile menyalinnya dari sana).
  - Timeout koneksi `pg` bawaannya 0 (v6: 5 detik), jadi atur eksplisit. Service `migrate` di
    `deploy/compose.yaml` perlu ikut membawa `prisma.config.ts`.
  - Uji: rehearsal Docker penuh (migrate, seed, API) dan alur transaksi yang memakai advisory lock, sebelum rilis.

- 2026-12-27 (agent): `chore/deps` dan Zod 4 sudah di-merge (PR #66, #67) dan API-nya dirilis 27 Des (`10a7adf`).
  Rencana Prisma 7 di atas tetap berlaku.
