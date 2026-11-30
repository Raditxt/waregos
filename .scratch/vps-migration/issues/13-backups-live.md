# 13 — Backups live and first restore drill

Status: ready-for-human
Type: task
Blocked by: 11, 06
Stage: 5 (**cutover gate**)
ADR: 0007

## Steps

1. Install `waregos-backup.timer`, enable, `systemctl list-timers`.
2. Manual run once; check the object in R2 and the success ping.
3. Let the timer run: **at least 4 consecutive scheduled runs (about 24 h)**, all on time in healthchecks.io.
4. Prove the alarm: make one run fail on purpose (e.g. wrong backup password for one run, or force `/fail`) → the **email** notification arrives (email only; Telegram was dropped in VM-09). Restore the setting and confirm the next run is green.
5. Disk check, following `deploy/README.md` section "Cek disk": create `/srv/waregos/diskcheck.env` (mode 0600, `HC_DISK_URL`), install the diskcheck service and timer units, and do a first run until the check is green. Then enable `waregos-diskcheck.timer`, `systemctl list-timers`. Finally, test the alarm once with `DISK_THRESHOLD=1` until the healthchecks.io email arrives, and do a normal run until the check is green again.
6. Restore drill on the laptop from a **production** R2 object (runbook from ticket 06).

## Acceptance

- [ ] ≥ 4 consecutive scheduled runs succeeded.
- [ ] Deliberate failure produced an email notification.
- [ ] Disk check: `/srv/waregos/diskcheck.env` is 0600 with `HC_DISK_URL`, first run green, `DISK_THRESHOLD=1` produced the healthchecks.io email, and the normal run after it is green again.
- [ ] Drill passed: row counts match the VPS, migrations 14/14, API logs in.
- [ ] Drill recorded in `docs/history.md`; roadmap stage 5 marked done.

## Comments
