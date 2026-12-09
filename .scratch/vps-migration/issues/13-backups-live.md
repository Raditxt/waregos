# 13 — Backups live and first restore drill

Status: ready-for-human
Type: task
Blocked by: 11, 06
Stage: 5 (**cutover gate**)
Schedule: 2026-12-09 (backup + alarm), 2026-12-10 (restore drill)
ADR: 0007
Host: Nevacloud Nevalite 1GB (1 vCPU, 1 GB RAM + 2 GB swap, 20 GB NVMe), Waregos only. ADR 0005 revision 2026-12-02.

## Steps

Order: backups and the alarm first (11 Dec), then the restore drill from production R2 (12 Dec). The drill is the cutover gate. The disk check moved to ticket 10.

1. Install `waregos-backup.timer`, enable, `systemctl list-timers`.
2. Manual run once; check the object in R2 and the success ping.
3. Let the timer run: **at least 4 consecutive scheduled runs (about 24 h)**, all on time in healthchecks.io.
4. Prove the alarm: make one run fail on purpose (e.g. wrong backup password for one run, or force `/fail`) → the **email** notification arrives (email only; Telegram was dropped in VM-09). Restore the setting and confirm the next run is green.
5. Confirm the disk check from ticket 10 is still green in healthchecks.io.
6. Restore drill on the laptop from a **production** R2 object (runbook from ticket 06).

## Acceptance

- [ ] ≥ 4 consecutive scheduled runs succeeded.
- [ ] Deliberate failure produced an email notification.
- [ ] Disk check (installed in ticket 10) still green.
- [ ] Drill passed: row counts match the VPS, migrations 14/14, API logs in.
- [ ] Drill recorded in `docs/history.md`; roadmap stage 5 marked done.

## Comments
- 2026-12-02: cek disk dipindah ke tiket 10. Urutan: backup + alarm (9 Des), lalu restore drill dari R2 produksi (10 Des) = gerbang cutover. Backup, alarm dan restore drill tidak pernah dipotong; kalau molor, tanggal cutover yang digeser.
- 2026-12-09: jadwal digeser 2 slot (VM-10b dan VM-11 selesai 8 dan 9 Des). Backup + alarm Jum 11 Des, restore drill dari R2 produksi Sab 12 Des.
