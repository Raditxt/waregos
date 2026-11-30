#!/bin/sh
# Cek pemakaian disk host (ADR 0006, gerbang cutover). Dipicu waregos-diskcheck.timer.
# Di atas ambang -> ping ${HC_DISK_URL}/fail dengan angkanya; selain itu ping sukses.
#
# Env (dari /srv/waregos/diskcheck.env lewat EnvironmentFile):
#   HC_DISK_URL     URL ping check `waregos-disk` (https://hc-ping.com/<uuid>), wajib
#   DISK_THRESHOLD  persen, default 80 (ubah hanya untuk uji)
#   DISK_PATHS      default "/ /var/lib/docker"; path di filesystem yang sama hanya dicek sekali
set -eu

THRESHOLD=${DISK_THRESHOLD:-80}
PATHS=${DISK_PATHS:-/ /var/lib/docker}

[ -n "${HC_DISK_URL:-}" ] || { echo "HC_DISK_URL kosong (isi di /srv/waregos/diskcheck.env)" >&2; exit 1; }
case "$THRESHOLD" in ''|*[!0-9]*) echo "DISK_THRESHOLD harus angka" >&2; exit 1 ;; esac

laporan=""
penuh=0
dilihat=" "
for p in $PATHS; do
  [ -e "$p" ] || continue
  # df -P: kolom 1 filesystem, 5 persen terpakai, 6 mount point.
  read -r fs pakai mnt <<EOF
$(df -P "$p" | awk 'NR == 2 { sub("%", "", $5); print $1, $5, $6 }')
EOF
  case "$dilihat" in *" $fs "*) continue ;; esac
  dilihat="$dilihat$fs "
  laporan="$laporan$mnt ${pakai}% ($fs); "
  [ "$pakai" -le "$THRESHOLD" ] || penuh=1
done

[ -n "$laporan" ] || { echo "tidak ada path yang bisa dicek: $PATHS" >&2; exit 1; }

if [ "$penuh" -eq 1 ]; then
  pesan="DISK > ${THRESHOLD}%: $laporan"
  akhiran=/fail
else
  pesan="OK <= ${THRESHOLD}%: $laporan"
  akhiran=""
fi
echo "$pesan"

# Gagal ping = exit != 0, supaya terlihat di journal; healthchecks tetap alarm karena ping tak datang.
curl -fsS -m 10 --retry 3 -o /dev/null --data-raw "$pesan" "${HC_DISK_URL}${akhiran}"

[ "$penuh" -eq 0 ]
