import { strict as assert } from 'node:assert'
import type { TransactionDto } from '@waregos/types'
import { cancelOption } from './cancellation'
import { formatShopDate, formatShopTime } from './format'

type Note = Pick<TransactionDto, 'status' | 'paymentMethod' | 'createdAt'>

// Jam ditulis dengan offset WITA (+08:00), jadi hasilnya tidak bergantung zona perangkat
const cash: Note = {
  status: 'COMPLETED', paymentMethod: 'CASH', createdAt: new Date('2026-12-27T10:00:00+08:00').toISOString(),
}
const at = (time: string) => new Date(time)

// Batas hari untuk nota tunai: 23.59 masih hari ini, 00.00 sudah besok
assert.equal(cancelOption(cash, at('2026-12-27T23:59:59.999+08:00')), 'ALLOWED')
assert.equal(cancelOption(cash, at('2026-12-28T00:00:00+08:00')), 'REPORT')

// Nota yang dibuat tepat di sekitar tengah malam
const lastMinute = { ...cash, createdAt: at('2026-12-27T23:59:00+08:00').toISOString() }
const midnight = { ...cash, createdAt: at('2026-12-28T00:00:00+08:00').toISOString() }
assert.equal(cancelOption(lastMinute, at('2026-12-27T23:59:30+08:00')), 'ALLOWED')
assert.equal(cancelOption(lastMinute, at('2026-12-28T00:00:00+08:00')), 'REPORT')
assert.equal(cancelOption(midnight, at('2026-12-28T00:00:00+08:00')), 'ALLOWED')

// Perangkat WIB: 23.00 WIB = 00.00 WITA, walau tanggal di perangkat belum berganti
assert.equal(cancelOption(cash, at('2026-12-27T22:59:00+07:00')), 'ALLOWED')
assert.equal(cancelOption(cash, at('2026-12-27T23:00:00+07:00')), 'REPORT')

// Hutang: tanggal berapa pun
const now = at('2026-12-27T20:00:00+08:00')
const lastMonth = at('2026-11-20T10:00:00+08:00').toISOString()
assert.equal(cancelOption({ ...cash, paymentMethod: 'DEBT' }, now), 'ALLOWED')
assert.equal(cancelOption({ ...cash, paymentMethod: 'DEBT', createdAt: lastMonth }, now), 'ALLOWED')

// Metode lain: tidak pernah, termasuk nota hari ini
for (const paymentMethod of ['TRANSFER', 'QRIS'] as const) {
  assert.equal(cancelOption({ ...cash, paymentMethod }, now), 'NONE')
  assert.equal(cancelOption({ ...cash, paymentMethod, createdAt: lastMonth }, now), 'NONE')
}

// Nota yang sudah dibatalkan atau dikembalikan
for (const status of ['CANCELLED', 'REFUNDED'] as const) {
  assert.equal(cancelOption({ ...cash, status }, now), 'NONE')
  assert.equal(cancelOption({ ...cash, status, createdAt: lastMonth }, now), 'NONE')
  assert.equal(cancelOption({ ...cash, status, paymentMethod: 'DEBT' }, now), 'NONE')
}

// Jam dan tanggal nota tampil dalam WITA
assert.equal(formatShopTime(lastMinute.createdAt), '23.59')
assert.equal(formatShopTime(midnight.createdAt), '00.00')
assert.equal(formatShopDate(midnight.createdAt), '28 Des 2026')

console.log('cancellation: semua tes lulus')
