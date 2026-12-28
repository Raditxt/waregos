import { strict as assert } from 'node:assert'
import { shopDateString } from '@waregos/utils'
import {
  cashChangeSinceClosing,
  cashRows,
  closeBookBlocker,
  formatCashInput,
  hasDayChanged,
  readCashCount,
  type DailyClosing,
} from './closing-cash'

// API baru: bayar hutang tampil sebagai baris sendiri
assert.deepEqual(
  cashRows({
    expectedCash: 120_000,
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
  cashRows({ expectedCash: 0, byPaymentMethod: { CASH: { total: 100_000 } } }),
  [{ label: 'Penjualan tunai', total: 100_000 }]
)

// API baru, hari tanpa pembayaran hutang: baris tetap tampil dengan nilai 0
assert.deepEqual(
  cashRows({ expectedCash: 0, byPaymentMethod: { CASH: { total: 100_000 } }, debtPayments: { count: 0, total: 0 } }),
  [
    { label: 'Penjualan tunai', total: 100_000 },
    { label: 'Bayar hutang', total: 0 },
  ]
)

// Nomor di bawah mengikuti tabel "Skenario tes" tiket 08 (.scratch/v1-polish)
const saved = (expectedCash: number, actualCash = expectedCash): DailyClosing => ({
  id: String(expectedCash),
  expectedCash,
  actualCash,
  difference: actualCash - expectedCash,
  notes: null,
  userName: 'Ibu',
  createdAt: '2026-12-28T13:00:00.000Z',
})
const change = (expectedCash: number, closings?: DailyClosing[]) =>
  cashChangeSinceClosing({ expectedCash, byPaymentMethod: { CASH: { total: 0 } }, closings })

// 8-12: peringatan membandingkan kas sistem dengan baris terbaru
assert.equal(change(520_000, [saved(500_000)]), 20_000)
assert.equal(change(520_000, [saved(520_000), saved(500_000)]), 0)
assert.equal(change(470_000, [saved(500_000)]), -30_000)
assert.equal(change(525_000, [saved(500_000)]), 25_000)
assert.equal(change(500_000, [saved(500_000)]), 0)
// Yang dibandingkan kas sistem, bukan kas aktual
assert.equal(change(500_000, [saved(500_000, 450_000)]), 0)
// Belum pernah ditutup, dan API lama yang belum mengirim closings
assert.equal(change(500_000, []), 0)
assert.equal(change(500_000), 0)
assert.equal(change(0.3, [saved(0.1 + 0.2)]), 0)

const NOW = new Date('2026-12-28T21:00:00+08:00')
const blocker = (actualCash: string, expectedCash: number, notes = '', date = '2026-12-28', now = NOW) =>
  closeBookBlocker({ date, count: readCashCount(actualCash, expectedCash), notes }, now)

// 1, 2: pas, tanpa catatan. Jumlah transaksi tidak dipakai
assert.equal(blocker('550.000', 550_000), null)
assert.equal(blocker('35.000', 35_000), null)

// 3, 4, 5: selisih wajib punya catatan
assert.equal(blocker('500.000', 550_000), 'Tulis catatan karena ada selisih.')
assert.equal(blocker('500.000', 550_000, '  \n'), 'Tulis catatan karena ada selisih.')
assert.equal(blocker('500.000', 550_000, 'transfer Bu Sari 50.000'), null)
assert.equal(blocker('560.000', 550_000), 'Tulis catatan karena ada selisih.')
assert.equal(blocker('560.000', 550_000, 'belum tahu'), null)

// 6: kas sistem naik setelah 409, isian lama jadi punya selisih
assert.deepEqual(readCashCount('500.000', 520_000), { actualCash: 500_000, difference: -20_000 })
assert.equal(blocker('500.000', 520_000), 'Tulis catatan karena ada selisih.')

// 14, 15: hanya hari ini dan kemarin (WITA)
const AFTER_MIDNIGHT = new Date('2026-12-29T00:15:00+08:00')
assert.equal(blocker('0', 0, '', '2026-12-28', AFTER_MIDNIGHT), null)
assert.equal(blocker('0', 0, '', '2026-12-29', AFTER_MIDNIGHT), null)
for (const date of ['2026-12-27', '2026-12-30']) {
  assert.equal(
    blocker('0', 0, '', date, AFTER_MIDNIGHT),
    'Tutup Buku hanya bisa untuk hari ini dan kemarin.'
  )
}

// 17: kosong ditolak, 0 diterima
assert.equal(blocker('', 0), 'Isi kas aktual dulu.')
assert.equal(blocker('0', 0), null)
// Tanda minus tetap terlihat dan ditolak, tidak diam-diam jadi angka positif
assert.equal(formatCashInput('-50000'), '-50.000')
assert.equal(formatCashInput('Rp 50000'), '50.000')
assert.equal(blocker('-50.000', 0, 'catatan'), 'Kas aktual tidak boleh negatif.')
assert.equal(blocker('-', 0), 'Isi kas aktual dulu.')
assert.equal(blocker('1.000.000.000', 1_000_000_000), null)
assert.equal(blocker('1.000.000.001', 0, 'catatan'), 'Kas aktual maksimal Rp1.000.000.000.')

// 20: perangkat WIB jam 23.30 tanggal 28 membuka Closing tanggal 29
assert.equal(shopDateString(new Date('2026-12-28T23:30:00+07:00')), '2026-12-29')

// Tab dibuka 28 Des lalu dibiarkan sampai lewat 00.00 WITA
const opened = { date: '2026-12-28', checkedOn: '2026-12-28' }
assert.equal(hasDayChanged(opened, new Date('2026-12-28T23:59:59+08:00')), false)
assert.equal(hasDayChanged(opened, new Date('2026-12-29T00:00:00+08:00')), true)
assert.equal(hasDayChanged(opened, new Date('2026-12-31T09:00:00+08:00')), true)
// Sudah memilih tetap menutup 28 Des: tidak ditanya lagi hari itu
const stayed = { date: '2026-12-28', checkedOn: '2026-12-29' }
assert.equal(hasDayChanged(stayed, new Date('2026-12-29T08:00:00+08:00')), false)
// Kemarin yang dipilih sendiri tidak diganggu, juga setelah tengah malam
const picked = { date: '2026-12-27', checkedOn: '2026-12-28' }
assert.equal(hasDayChanged(picked, new Date('2026-12-28T21:00:00+08:00')), false)
assert.equal(hasDayChanged(picked, new Date('2026-12-29T00:15:00+08:00')), false)

console.log('closing-cash: semua tes lulus')
