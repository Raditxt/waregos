# 16 — Hapus data uji cutover sebelum stok awal

Status: resolved
Type: task
Blocked by: 14
Stage: 6
Schedule: sebelum input stok awal 27–28 Des 2026 (tanggal dari PM)
ADR: 0006

Keputusan Raditya 2026-12-15: data uji cutover (VM-14) tidak dibiarkan di produksi. Dihapus sekali lewat SQL manual
di VPS sebelum stok awal, supaya laporan, ledger stok, dan dead stock mulai bersih. Ini pengecualian tercatat dari
aturan "pembelian immutable": barisnya data uji, bukan transaksi toko.

## Data uji (15 Des 2026, 18:41 WIB)

| Tabel | Baris |
|---|---|
| `products` | `TEST Cutover`, id `96a421db-97d8-4dfb-b564-9a3ab786d38d` (sudah soft delete) |
| `purchases` + `purchase_items` | `PRC-20261215-8964C0D4`, id `c57eee10-4545-4293-ba16-0adac21f57da`, 1 item |
| `transactions` + `transaction_items` | `TRX-20261215-81D00E51`, id `92b18e67-116e-4b1a-860e-6cab1a65d406`, CASH Rp1.000, 1 item |
| `stock_movements` | 2 baris (masuk pembelian, keluar penjualan) |
| `price_history` | 0 |

`activity_logs` tidak dihapus: jejak audit uji dan penghapusannya tetap ada.

## Steps

1. Backup manual dulu: `sudo systemctl start waregos-backup.service`, pastikan baris `OK:` di journal.
2. Jalankan SQL di bawah sebagai `postgres` lewat `docker compose ... exec -T db psql -U postgres -d waregos -v ON_ERROR_STOP=1`.
   SQL membatalkan semuanya kalau jumlah baris tidak persis sesuai tabel di atas.
3. Cek: `transactions`, `purchases`, `stock_movements` kembali ke jumlah sebelum cutover (0), produk 18.

```sql
BEGIN;
DO $$
DECLARE
  p uuid := '96a421db-97d8-4dfb-b564-9a3ab786d38d';
  t uuid := '92b18e67-116e-4b1a-860e-6cab1a65d406';
  pu uuid := 'c57eee10-4545-4293-ba16-0adac21f57da';
  n int;
BEGIN
  PERFORM 1 FROM products WHERE id = p::text AND name = 'TEST Cutover';
  IF NOT FOUND THEN RAISE EXCEPTION 'produk TEST Cutover tidak ditemukan'; END IF;
  -- produk uji tidak boleh dipakai transaksi/pembelian lain
  SELECT count(*) INTO n FROM transaction_items WHERE product_id = p::text AND transaction_id <> t::text;
  IF n <> 0 THEN RAISE EXCEPTION 'produk uji ada di transaksi lain: %', n; END IF;
  SELECT count(*) INTO n FROM purchase_items WHERE product_id = p::text AND purchase_id <> pu::text;
  IF n <> 0 THEN RAISE EXCEPTION 'produk uji ada di pembelian lain: %', n; END IF;
  -- transaksi/pembelian uji hanya berisi produk uji
  SELECT count(*) INTO n FROM transaction_items WHERE transaction_id = t::text AND product_id <> p::text;
  IF n <> 0 THEN RAISE EXCEPTION 'transaksi uji berisi produk lain'; END IF;
  SELECT count(*) INTO n FROM purchase_items WHERE purchase_id = pu::text AND product_id <> p::text;
  IF n <> 0 THEN RAISE EXCEPTION 'pembelian uji berisi produk lain'; END IF;
  SELECT count(*) INTO n FROM debt_transactions WHERE transaction_id = t::text;
  IF n <> 0 THEN RAISE EXCEPTION 'transaksi uji punya hutang'; END IF;

  DELETE FROM stock_movements WHERE product_id = p::text;
  GET DIAGNOSTICS n = ROW_COUNT; IF n <> 2 THEN RAISE EXCEPTION 'stock_movements: % (harus 2)', n; END IF;
  DELETE FROM transaction_items WHERE transaction_id = t::text;
  GET DIAGNOSTICS n = ROW_COUNT; IF n <> 1 THEN RAISE EXCEPTION 'transaction_items: % (harus 1)', n; END IF;
  DELETE FROM transactions WHERE id = t::text;
  GET DIAGNOSTICS n = ROW_COUNT; IF n <> 1 THEN RAISE EXCEPTION 'transactions: % (harus 1)', n; END IF;
  DELETE FROM purchase_items WHERE purchase_id = pu::text;
  GET DIAGNOSTICS n = ROW_COUNT; IF n <> 1 THEN RAISE EXCEPTION 'purchase_items: % (harus 1)', n; END IF;
  DELETE FROM purchases WHERE id = pu::text;
  GET DIAGNOSTICS n = ROW_COUNT; IF n <> 1 THEN RAISE EXCEPTION 'purchases: % (harus 1)', n; END IF;
  DELETE FROM price_history WHERE product_id = p::text;
  DELETE FROM products WHERE id = p::text;
  GET DIAGNOSTICS n = ROW_COUNT; IF n <> 1 THEN RAISE EXCEPTION 'products: % (harus 1)', n; END IF;
END $$;
COMMIT;
```

## Acceptance

- [x] Backup manual OK sebelum SQL.
- [x] SQL selesai tanpa EXCEPTION; `products` 18, `transactions` 0, `purchases` 0, `stock_movements` 0.
- [x] Dashboard admin: transaksi dan omzet 15 Des kosong.
- [x] Komentar di tiket ini dengan tanggal dan hasil hitung baris.

## Comments
- 2026-12-15: dibuat dari keputusan cutover VM-14. Jangan dijalankan setelah transaksi asli pertama masuk tanpa cek ulang guard SQL.
- 2026-12-21 (09:42 WIB): dijalankan lewat wizard di server, 20/20 lulus. Data asli selain data uji: 0 baris, jadi guard tidak perlu dicek ulang.
  Backup manual `waregos-20261221-024248Z.dump.age` (45.435 byte, 109 baris daftar isi) OK dan ada di R2. Uji kering (`ROLLBACK`) lulus, lalu `COMMIT`.
  Jumlah baris: products 19 → 18, transactions 1 → 0, transaction_items 1 → 0, purchases 1 → 0, purchase_items 1 → 0,
  stock_movements 2 → 0, price_history 0 → 0, debt_transactions 0 → 0, activity_logs 91 → 91. SQL dijalankan ulang: batal
  ("produk TEST Cutover tidak ditemukan"). Dashboard admin 15 Des kosong, TRX/PRC uji dan produk `TEST Cutover` tidak ada.
