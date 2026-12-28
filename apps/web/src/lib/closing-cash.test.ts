import { strict as assert } from 'node:assert'
import { cashRows } from './closing-cash'

// API baru: bayar hutang tampil sebagai baris sendiri
assert.deepEqual(
  cashRows({
    byPaymentMethod: { CASH: { total: 100_000 } },
    debtPayments: { count: 1, total: 20_000 },
  }),
  [
    { label: 'Penjualan tunai', total: 100_000 },
    { label: 'Bayar hutang', total: 20_000 },
  ]
)

// API lama belum mengirim debtPayments: barisnya tidak tampil dan halaman tetap jalan
assert.deepEqual(
  cashRows({ byPaymentMethod: { CASH: { total: 100_000 } } }),
  [{ label: 'Penjualan tunai', total: 100_000 }]
)

// API baru, hari tanpa pembayaran hutang: baris tetap tampil dengan nilai 0
assert.deepEqual(
  cashRows({ byPaymentMethod: { CASH: { total: 100_000 } }, debtPayments: { count: 0, total: 0 } }),
  [
    { label: 'Penjualan tunai', total: 100_000 },
    { label: 'Bayar hutang', total: 0 },
  ]
)

console.log('closing-cash: semua tes lulus')
