-- Data dummy untuk rehearsal VM-10b: SATU database buangan (`waregos_rehearsal`), BUKAN `waregos`.
-- Semua nama berawalan `TEST ` (aturan roadmap). Volume kira-kira satu tahun toko:
--   psql -v hari=365 -v trx_per_hari=100 -f rehearsal-dummy-data.sql
-- (default kalau -v tidak diberikan: 365 hari, 100 transaksi per hari)
-- Jalankan sebagai `waregos_owner` SETELAH migrate (14 migrasi), supaya tabel dimiliki owner
-- dan grant default untuk `waregos_app`/`waregos_backup` ikut berlaku.
-- Login dummy: test_admin / uji-rehearsal-10b (hanya ada di database buangan ini).

\set ON_ERROR_STOP on
\if :{?hari}
\else
  \set hari 365
\endif
\if :{?trx_per_hari}
\else
  \set trx_per_hari 100
\endif

-- Pengaman: tolak jalan di database selain waregos_rehearsal.
SELECT current_database() = 'waregos_rehearsal' AS db_benar \gset
\if :db_benar
\else
  DO $$ BEGIN RAISE EXCEPTION 'DITOLAK: script ini hanya boleh jalan di database waregos_rehearsal'; END $$;
\endif

BEGIN;
SELECT setseed(0.42) AS _seed \gset

-- Pengguna dummy. Hash bcrypt (cost 10) untuk password `uji-rehearsal-10b`.
INSERT INTO users (id, name, username, password_hash, role, updated_at) VALUES
  (gen_random_uuid()::text, 'TEST Admin', 'test_admin', '$2a$10$ZlYr3B1AobEuvOw0x52VPeSn.Bz/FvnsPdQluCnvBH3mhofpyzHm.', 'ADMIN', now()),
  (gen_random_uuid()::text, 'TEST Kasir', 'test_kasir', '$2a$10$ZlYr3B1AobEuvOw0x52VPeSn.Bz/FvnsPdQluCnvBH3mhofpyzHm.', 'CASHIER', now());

INSERT INTO categories (id, name)
SELECT gen_random_uuid()::text, 'TEST ' || n
FROM unnest(ARRAY['Minuman','Makanan','Snack','Rokok','Sembako','Kebersihan','Lainnya']) AS n;

INSERT INTO units (id, name, symbol)
SELECT gen_random_uuid()::text, 'TEST ' || n, 'test-' || s
FROM (VALUES ('Pieces','pcs'),('Botol','btl'),('Bungkus','bks'),('Dus','dus'),('Kilogram','kg')) AS u(n, s);

INSERT INTO suppliers (id, name, phone, address)
SELECT gen_random_uuid()::text, 'TEST Supplier ' || g, '0800000' || lpad(g::text, 4, '0'), 'TEST Alamat ' || g
FROM generate_series(1, 10) g;

-- 400 produk.
INSERT INTO products (id, name, sku, barcode, category_id, unit_id, buy_price, sell_price, stock,
                      min_stock, expiry_date, last_sold_at, updated_at)
SELECT gen_random_uuid()::text,
       'TEST Produk ' || lpad(g::text, 4, '0'),
       'TEST-SKU-' || g,
       'TEST899' || lpad(g::text, 8, '0'),
       (SELECT id FROM categories WHERE name LIKE 'TEST %' ORDER BY name OFFSET (g % 7) LIMIT 1),
       (SELECT id FROM units WHERE name LIKE 'TEST %' ORDER BY name OFFSET (g % 5) LIMIT 1),
       b, round(b * 1.2, -2), 50 + (g % 100), 5,
       CASE WHEN g % 4 = 0 THEN now() + (g % 300) * interval '1 day' END,
       now() - (g % 30) * interval '1 day',
       now()
FROM generate_series(1, 400) g, LATERAL (SELECT (1000 + (g * 137) % 49000)::numeric(12,2) AS b) p;

CREATE TEMP TABLE p AS
SELECT row_number() OVER (ORDER BY name) AS i, id, buy_price, sell_price FROM products WHERE name LIKE 'TEST %';
CREATE TEMP TABLE u AS SELECT id FROM users WHERE username = 'test_admin';
CREATE TEMP TABLE k AS SELECT id FROM users WHERE username = 'test_kasir';

-- Pembelian: satu saldo awal + satu restok per minggu (40 baris per nota).
CREATE TEMP TABLE pb AS
SELECT gen_random_uuid()::text AS id, w,
       CASE WHEN w = 0 THEN 'OPENING' ELSE 'PURCHASE' END::"PurchaseKind" AS kind,
       now() - (:hari - w * 7) * interval '1 day' AS t
FROM generate_series(0, :hari / 7) w;

INSERT INTO purchases (id, invoice_number, supplier_id, user_id, status, total_amount, notes,
                       purchased_at, created_at, kind, supplier_ref)
SELECT pb.id, 'TEST-PB-' || lpad(w::text, 5, '0'),
       CASE WHEN kind = 'PURCHASE' THEN (SELECT id FROM suppliers WHERE name LIKE 'TEST %' ORDER BY name OFFSET (w % 10) LIMIT 1) END,
       (SELECT id FROM u), 'RECEIVED', 0, 'TEST restok minggu ' || w, t, t, kind,
       CASE WHEN kind = 'PURCHASE' THEN 'TEST-NOTA-' || w END
FROM pb;

CREATE TEMP TABLE pbi AS
SELECT gen_random_uuid()::text AS id, pb.id AS purchase_id, pb.t, p.id AS product_id,
       10 + (j * 7 + w) % 40 AS qty, p.buy_price
FROM pb CROSS JOIN generate_series(1, 40) j
JOIN p ON p.i = 1 + ((j * 13 + pb.w * 41) % 400);

INSERT INTO purchase_items (id, purchase_id, product_id, quantity, buy_price, subtotal, expiry_date)
SELECT id, purchase_id, product_id, qty, buy_price, qty * buy_price,
       CASE WHEN qty % 3 = 0 THEN (t + interval '180 days')::date END
FROM pbi;

-- Database buangan saja: total nota diisi setelah item dibuat (bukan koreksi record produksi).
UPDATE purchases x SET total_amount = s.total
FROM (SELECT purchase_id, sum(qty * buy_price) AS total FROM pbi GROUP BY purchase_id) s
WHERE x.id = s.purchase_id;

INSERT INTO stock_movements (id, product_id, type, quantity, stock_before, stock_after, purchase_id,
                             user_id, notes, created_at, unit_cost)
SELECT gen_random_uuid()::text, product_id, 'PURCHASE_IN', qty, 100, 100 + qty, purchase_id,
       (SELECT id FROM u), 'TEST restok', t, buy_price
FROM pbi;

-- Penjualan: :trx_per_hari transaksi per hari, 1–5 item per transaksi.
CREATE TEMP TABLE tx AS
SELECT gen_random_uuid()::text AS id, d, n,
       now() - (:hari - d) * interval '1 day' + (7 * 3600 + n * 500) * interval '1 second' AS t,
       CASE WHEN random() < 0.05 THEN 'DEBT' WHEN random() < 0.15 THEN 'QRIS' ELSE 'CASH' END::"PaymentMethod" AS pay,
       1 + floor(random() * 5)::int AS jml
FROM generate_series(1, :hari) d, generate_series(1, :trx_per_hari) n;

CREATE TEMP TABLE txi AS
SELECT gen_random_uuid()::text AS id, tx.id AS transaction_id, tx.t, p.id AS product_id,
       1 + floor(random() * 3)::int AS qty, p.buy_price, p.sell_price
FROM tx CROSS JOIN LATERAL (SELECT 1 + floor(random() * 400)::int AS r FROM generate_series(1, tx.jml)) j
JOIN p ON p.i = j.r;

INSERT INTO transactions (id, invoice_number, user_id, status, payment_method, total_amount,
                          paid_amount, change_amount, notes, idempotency_key, created_at)
SELECT tx.id, 'TEST-INV-' || to_char(tx.t, 'YYYYMMDD') || '-' || lpad(n::text, 4, '0'),
       (SELECT id FROM k), 'COMPLETED', pay, s.total,
       CASE WHEN pay = 'DEBT' THEN 0 ELSE ceil(s.total / 5000) * 5000 END,
       CASE WHEN pay = 'DEBT' THEN 0 ELSE ceil(s.total / 5000) * 5000 - s.total END,
       NULL, gen_random_uuid()::text, tx.t
FROM tx JOIN (SELECT transaction_id, sum(qty * sell_price) AS total FROM txi GROUP BY transaction_id) s
  ON s.transaction_id = tx.id;

INSERT INTO transaction_items (id, transaction_id, product_id, quantity, buy_price, sell_price, subtotal)
SELECT id, transaction_id, product_id, qty, buy_price, sell_price, qty * sell_price FROM txi;

INSERT INTO stock_movements (id, product_id, type, quantity, stock_before, stock_after, transaction_id,
                             user_id, notes, created_at)
SELECT gen_random_uuid()::text, product_id, 'SALE_OUT', qty, 100, 100 - qty, transaction_id,
       (SELECT id FROM k), NULL, t
FROM txi;

-- Hutang: transaksi DEBT + pembayaran sebagian seminggu kemudian.
INSERT INTO debt_transactions (id, customer_name, transaction_id, type, amount, items, notes, created_by, created_at)
SELECT gen_random_uuid()::text, 'TEST Pelanggan ' || (1 + abs(hashtext(x.id)) % 30), x.id, 'DEBT', x.total_amount,
       (SELECT jsonb_agg(jsonb_build_object('productId', i.product_id, 'quantity', i.quantity, 'subtotal', i.subtotal))
          FROM transaction_items i WHERE i.transaction_id = x.id),
       NULL, x.user_id, x.created_at
FROM transactions x WHERE x.payment_method = 'DEBT' AND x.invoice_number LIKE 'TEST-%';

INSERT INTO debt_transactions (id, customer_name, transaction_id, type, amount, notes, created_by, created_at)
SELECT gen_random_uuid()::text, customer_name, NULL, 'PAYMENT', round(amount / 2, -2), 'TEST bayar sebagian',
       created_by, created_at + interval '7 days'
FROM debt_transactions WHERE type = 'DEBT' AND customer_name LIKE 'TEST %';

-- Harga: satu perubahan per produk.
INSERT INTO price_history (id, product_id, old_price, new_price, changed_by, reason, created_at)
SELECT gen_random_uuid()::text, id, sell_price - 500, sell_price, (SELECT id FROM u), 'TEST naik harga',
       now() - (:hari / 2) * interval '1 day'
FROM p;

-- Log aktivitas: satu per transaksi dan per pembelian, seperti ActivityService.log.
INSERT INTO activity_logs (id, user_id, action, entity_type, entity_id, details, ip_address, created_at)
SELECT gen_random_uuid()::text, user_id, 'CREATE_TRANSACTION', 'Transaction', id,
       jsonb_build_object('invoiceNumber', invoice_number, 'totalAmount', total_amount, 'paymentMethod', payment_method),
       '10.89.10.1', created_at
FROM transactions WHERE invoice_number LIKE 'TEST-%'
UNION ALL
SELECT gen_random_uuid()::text, user_id, 'CREATE_PURCHASE', 'Purchase', id,
       jsonb_build_object('invoiceNumber', invoice_number, 'totalAmount', total_amount),
       '10.89.10.1', created_at
FROM purchases WHERE invoice_number LIKE 'TEST-%';

COMMIT;

SELECT 'data dummy selesai: ' || (SELECT count(*) FROM transactions) || ' transaksi, '
       || (SELECT count(*) FROM transaction_items) || ' item, '
       || (SELECT count(*) FROM stock_movements) || ' pergerakan stok, '
       || pg_size_pretty(pg_database_size(current_database())) || ' database' AS hasil;
