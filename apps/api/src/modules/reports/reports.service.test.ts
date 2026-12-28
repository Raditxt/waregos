import { strict as assert } from 'node:assert'
import type { PrismaClient } from '@prisma/client'
import { ClosingError, ReportsService } from './reports.service'
import { closeBookSchema } from './reports.schema'

type Sale = {
  invoiceNumber: string
  status: 'COMPLETED' | 'CANCELLED'
  paymentMethod: 'CASH' | 'DEBT' | 'QRIS'
  totalAmount: number
  createdAt: Date
  items: { quantity: number; buyPrice: number; subtotal: number }[]
}
type DebtEntry = { type: 'DEBT' | 'PAYMENT' | 'CANCEL'; amount: number; createdAt: Date }
type ClosingRow = {
  id: string
  closingDate: Date
  expectedCash: number
  actualCash: number
  notes: string | null
  userId: string
  createdAt: Date
}
type Where = Record<string, unknown>

// Penyaring baris seperti Prisma, sebatas yang dipakai laporan. Operator lain melempar error
// supaya tes tidak diam-diam lulus dengan filter yang diabaikan.
function matches(row: object, where: Where): boolean {
  return Object.entries(where).every(([key, cond]) => {
    const value = (row as Where)[key]
    if (typeof cond === 'string') return value === cond
    if (cond instanceof Date) return (value as Date).getTime() === cond.getTime()
    return Object.entries(cond as Record<string, Date>).every(([op, limit]) => {
      if (op === 'gte') return (value as Date) >= limit
      if (op === 'lte') return (value as Date) <= limit
      throw new Error(`Filter "${key}.${op}" belum didukung Prisma tiruan`)
    })
  })
}

// Seperti Prisma: _sum bernilai null kalau tidak ada baris
const sumOf = (values: number[]) => (values.length ? values.reduce((sum, v) => sum + v, 0) : null)

// Toko tiruan: isi sales, debts, dan rows boleh diubah di tengah skenario
function shop(sales: Sale[] = [], debts: DebtEntry[] = []) {
  const rows: ClosingRow[] = []
  const withUser = (row: ClosingRow) => ({ ...row, user: { name: `Nama ${row.userId}` } })
  const prisma = {
    transaction: {
      findMany: async ({ where }: { where: Where }) => sales.filter((s) => matches(s, where)),
      count: async ({ where }: { where: Where }) => sales.filter((s) => matches(s, where)).length,
      findFirst: async ({ where }: { where: Where }) =>
        sales
          .filter((s) => matches(s, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null,
      aggregate: async ({ where }: { where: Where }) => ({
        _sum: { totalAmount: sumOf(sales.filter((s) => matches(s, where)).map((s) => s.totalAmount)) },
      }),
    },
    debtTransaction: {
      aggregate: async ({ where }: { where: Where }) => {
        const found = debts.filter((d) => matches(d, where))
        return { _count: found.length, _sum: { amount: sumOf(found.map((d) => d.amount)) } }
      },
    },
    dailyClosing: {
      findMany: async ({ where }: { where: Where }) =>
        rows
          .filter((r) => matches(r, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id))
          .map(withUser),
      create: async ({ data }: { data: Omit<ClosingRow, 'id'> }) => {
        const row = { id: String(rows.length + 1), ...data }
        rows.push(row)
        return withUser(row)
      },
    },
  }
  const service = new ReportsService(prisma as unknown as PrismaClient)
  return {
    sales,
    debts,
    rows,
    get: (day = '2026-12-28') => service.getClosing(new Date(day)),
    // Lewat schema dulu, seperti route
    close: (
      input: { date?: string; expectedCash: number; actualCash: number; notes?: string },
      { userId = 'kasir', now = CLOSE_TIME } = {}
    ) => service.closeBook(closeBookSchema.parse({ date: '2026-12-28', ...input }), userId, now),
  }
}

const closing = (day: string, data: { sales?: Sale[]; debts?: DebtEntry[] }) =>
  shop(data.sales, data.debts).get(day)

const at = (iso: string) => new Date(iso)
const NOON = at('2026-12-28T12:00:00+08:00')
const CLOSE_TIME = at('2026-12-28T21:00:00+08:00')

// Satu barang per nota, modal 80% dari harga jual
const sale = (
  paymentMethod: Sale['paymentMethod'],
  totalAmount: number,
  status: Sale['status'] = 'COMPLETED'
): Sale => ({
  invoiceNumber: 'TRX-TES',
  status,
  paymentMethod,
  totalAmount,
  createdAt: NOON,
  items: [{ quantity: 1, buyPrice: totalAmount * 0.8, subtotal: totalAmount }],
})
const debtEntry = (type: DebtEntry['type'], amount: number, createdAt = NOON): DebtEntry => ({
  type,
  amount,
  createdAt,
})

async function rejects(promise: Promise<unknown>, code: ClosingError['code'], expectedCash?: number) {
  await assert.rejects(promise, (err: unknown) => {
    assert.ok(err instanceof ClosingError)
    assert.equal(err.code, code)
    assert.equal(err.expectedCash, expectedCash)
    return true
  })
}

// Nomor di komentar mengikuti tabel "Skenario tes" tiket 08 (.scratch/v1-polish)
async function closeBookTests() {
  // 1: tunai + bayar hutang, nota hutang tidak ikut. Pas, jadi tanpa catatan
  {
    const s = shop([sale('CASH', 500_000), sale('DEBT', 80_000)], [
      debtEntry('DEBT', 80_000),
      debtEntry('PAYMENT', 50_000),
    ])
    const row = await s.close({ expectedCash: 550_000, actualCash: 550_000 })
    assert.equal(row.expectedCash, 550_000)
    assert.equal(row.difference, 0)
    assert.equal(row.notes, null)
    assert.deepEqual((await s.get()).closings, [row])
  }

  // 2: hari yang isinya cuma bayar hutang bisa ditutup
  {
    const s = shop([], [debtEntry('PAYMENT', 20_000), debtEntry('PAYMENT', 15_000)])
    assert.equal((await s.close({ expectedCash: 35_000, actualCash: 35_000 })).expectedCash, 35_000)
  }

  // 3, 4, 5: selisih kurang atau lebih wajib punya catatan
  {
    const s = shop([sale('CASH', 550_000)])
    await rejects(s.close({ expectedCash: 550_000, actualCash: 500_000 }), 'CLOSING_NOTE_REQUIRED')
    await rejects(
      s.close({ expectedCash: 550_000, actualCash: 500_000, notes: ' \n\t ' }),
      'CLOSING_NOTE_REQUIRED'
    )
    await rejects(s.close({ expectedCash: 550_000, actualCash: 560_000 }), 'CLOSING_NOTE_REQUIRED')
    assert.equal(s.rows.length, 0)

    const short = await s.close({
      expectedCash: 550_000,
      actualCash: 500_000,
      notes: ' transfer Bu Sari 50.000 ',
    })
    assert.equal(short.difference, -50_000)
    assert.equal(short.notes, 'transfer Bu Sari 50.000')

    const over = await s.close({ expectedCash: 550_000, actualCash: 560_000, notes: 'belum tahu' })
    assert.equal(over.difference, 10_000)
  }

  // 6, 7: angka di layar beda dari hitungan server, tidak ada yang disimpan.
  // Diperiksa sebelum catatan: selisih 500.000 vs 520.000 belum pernah dilihat pengguna.
  {
    const s = shop([sale('CASH', 500_000)])
    s.sales.push(sale('CASH', 20_000))
    await rejects(s.close({ expectedCash: 500_000, actualCash: 500_000 }), 'CASH_CHANGED', 520_000)
    await rejects(s.close({ expectedCash: 1_000, actualCash: 520_000 }), 'CASH_CHANGED', 520_000)
    assert.equal(s.rows.length, 0)
  }

  // 8, 9: penjualan setelah tutup tidak mengubah baris lama, tutup ulang menambah baris
  {
    const s = shop([sale('CASH', 500_000)])
    const first = await s.close({ expectedCash: 500_000, actualCash: 500_000 })
    s.sales.push(sale('CASH', 20_000))
    let res = await s.get()
    assert.equal(res.expectedCash, 520_000)
    assert.deepEqual(res.closings, [first])

    const second = await s.close(
      { expectedCash: 520_000, actualCash: 520_000 },
      { now: at('2026-12-28T21:30:00+08:00') }
    )
    res = await s.get()
    assert.deepEqual(res.closings, [second, first])
    assert.equal(res.closings[0].expectedCash, res.expectedCash)
  }

  // 10, 11, 12: kejadian setelah tutup. Nota hutang tidak mengubah kas sistem
  {
    const cancelled = sale('CASH', 30_000)
    const s = shop([sale('CASH', 470_000), cancelled])
    await s.close({ expectedCash: 500_000, actualCash: 500_000 })

    cancelled.status = 'CANCELLED'
    assert.equal((await s.get()).expectedCash, 470_000)

    s.debts.push(debtEntry('PAYMENT', 55_000))
    assert.equal((await s.get()).expectedCash, 525_000)

    const credit = sale('DEBT', 40_000)
    s.sales.push(credit)
    s.debts.push(debtEntry('DEBT', 40_000))
    assert.equal((await s.get()).expectedCash, 525_000)
    credit.status = 'CANCELLED'
    s.debts.push(debtEntry('CANCEL', 40_000))
    assert.equal((await s.get()).expectedCash, 525_000)

    assert.equal((await s.get()).closings[0].expectedCash, 500_000)
  }

  // 13: koreksi salah catat bayar hutang tidak menurunkan kas sistem
  {
    const s = shop([], [debtEntry('PAYMENT', 50_000), debtEntry('DEBT', 50_000), debtEntry('PAYMENT', 30_000)])
    await rejects(s.close({ expectedCash: 80_000, actualCash: 30_000 }), 'CLOSING_NOTE_REQUIRED')
    const row = await s.close({ expectedCash: 80_000, actualCash: 30_000, notes: 'salah catat 50.000' })
    assert.equal(row.difference, -50_000)
  }

  // 14, 15: hanya hari ini dan kemarin menurut jam toko
  {
    const s = shop()
    const now = at('2026-12-29T00:15:00+08:00')
    const empty = { expectedCash: 0, actualCash: 0 }
    const row = await s.close({ ...empty, date: '2026-12-28' }, { now })
    assert.equal(s.rows[0].closingDate.toISOString(), '2026-12-28T00:00:00.000Z')
    assert.equal(row.createdAt, '2026-12-28T16:15:00.000Z')
    assert.equal((await s.get('2026-12-28')).closings.length, 1)
    assert.equal((await s.get('2026-12-29')).closings.length, 0)

    await s.close({ ...empty, date: '2026-12-29' }, { now })
    await rejects(s.close({ ...empty, date: '2026-12-27' }, { now }), 'CLOSING_DATE_NOT_ALLOWED')
    await rejects(s.close({ ...empty, date: '2026-12-30' }, { now }), 'CLOSING_DATE_NOT_ALLOWED')
    // Tanggal diperiksa sebelum kas sistem
    await rejects(
      s.close({ expectedCash: 1, actualCash: 5, date: '2026-12-27' }, { now }),
      'CLOSING_DATE_NOT_ALLOWED'
    )
    assert.equal(s.rows.length, 2)
  }

  // 16: batas hari pada 00.00 WITA, untuk penjualan juga
  {
    const s = shop([
      { ...sale('CASH', 10_000), createdAt: at('2026-12-27T23:59:59.000+08:00') },
      { ...sale('CASH', 7_000), createdAt: at('2026-12-28T00:00:00.000+08:00') },
    ])
    await s.close({ date: '2026-12-27', expectedCash: 10_000, actualCash: 10_000 })
    await s.close({ date: '2026-12-28', expectedCash: 7_000, actualCash: 7_000 })
  }

  // 17: 0 adalah hitungan yang sah, kosong bukan
  {
    const s = shop()
    assert.equal((await s.close({ expectedCash: 0, actualCash: 0 })).difference, 0)
  }

  // 18, 19: tiap tutup buku menambah baris dengan nama penutupnya, juga pada detik yang sama
  {
    const s = shop()
    const empty = { expectedCash: 0, actualCash: 0 }
    await Promise.all([s.close(empty), s.close(empty, { userId: 'admin' })])
    assert.deepEqual((await s.get()).closings.map((c) => c.userName), ['Nama admin', 'Nama kasir'])
  }

  // Dibandingkan dalam sen: 0,1 + 0,2 tidak boleh dianggap berubah
  {
    const s = shop([sale('CASH', 0.1), sale('CASH', 0.2)])
    const row = await s.close({ expectedCash: 0.3, actualCash: 1, notes: 'pembulatan' })
    assert.equal(row.difference, 0.7)
  }
}

function schemaTests() {
  const valid = { date: '2026-12-28', expectedCash: 0, actualCash: 0 }
  const firstError = (input: object) => {
    const r = closeBookSchema.safeParse(input)
    return r.success ? null : r.error.issues[0].message
  }
  assert.equal(firstError(valid), null)
  assert.equal(firstError({ ...valid, actualCash: undefined }), 'Kas aktual wajib diisi')
  assert.equal(firstError({ ...valid, actualCash: null }), 'Kas aktual wajib diisi')
  assert.equal(firstError({ ...valid, actualCash: '' }), 'Kas aktual wajib diisi')
  assert.equal(firstError({ ...valid, actualCash: -1 }), 'Kas aktual tidak boleh negatif')
  assert.equal(firstError({ ...valid, actualCash: 0.5 }), 'Kas aktual harus bilangan bulat')
  assert.equal(firstError({ ...valid, actualCash: 1_000_000_000 }), null)
  assert.equal(firstError({ ...valid, actualCash: 1_000_000_001 }), 'Kas aktual maksimal Rp1.000.000.000')
  assert.equal(firstError({ ...valid, expectedCash: undefined }), 'Kas sistem wajib dikirim')
  assert.equal(firstError({ ...valid, notes: 'a'.repeat(500) }), null)
  assert.equal(firstError({ ...valid, notes: 'a'.repeat(501) }), 'Catatan maksimal 500 karakter')
  for (const date of [undefined, '28-12-2026', '2026-02-30', '2026-12-28T00:00:00Z']) {
    assert.equal(firstError({ ...valid, date }), 'Tanggal harus berformat YYYY-MM-DD')
  }
}

async function main() {
  // Bayar hutang masuk kas, tapi tidak masuk omzet dan profit
  {
    const res = await closing('2026-12-28', {
      sales: [sale('CASH', 100_000), sale('DEBT', 50_000)],
      debts: [debtEntry('DEBT', 50_000), debtEntry('PAYMENT', 20_000)],
    })
    assert.equal(res.expectedCash, 120_000)
    assert.deepEqual(res.debtPayments, { count: 1, total: 20_000 })
    assert.equal(res.totalRevenue, 150_000)
    assert.equal(res.totalProfit, 30_000)
    assert.equal(res.byPaymentMethod.CASH.total, 100_000)
  }

  // Hari yang isinya cuma bayar hutang
  {
    const res = await closing('2026-12-28', {
      debts: [debtEntry('PAYMENT', 20_000), debtEntry('PAYMENT', 15_000)],
    })
    assert.equal(res.expectedCash, 35_000)
    assert.deepEqual(res.debtPayments, { count: 2, total: 35_000 })
    assert.equal(res.totalRevenue, 0)
    assert.equal(res.totalProfit, 0)
    assert.equal(res.totalTransactions, 0)
  }

  // Batas hari pada 00.00 WITA
  {
    const debts = [
      debtEntry('PAYMENT', 10_000, at('2026-12-27T23:59:59.999+08:00')),
      debtEntry('PAYMENT', 7_000, at('2026-12-28T00:00:00.000+08:00')),
    ]
    assert.equal((await closing('2026-12-27', { debts })).expectedCash, 10_000)
    assert.equal((await closing('2026-12-28', { debts })).expectedCash, 7_000)
  }

  // Catat Hutang manual dan CANCEL tidak mengubah kas maupun omzet
  {
    const res = await closing('2026-12-28', {
      sales: [sale('CASH', 100_000)],
      debts: [debtEntry('DEBT', 30_000), debtEntry('CANCEL', 50_000)],
    })
    assert.equal(res.expectedCash, 100_000)
    assert.deepEqual(res.debtPayments, { count: 0, total: 0 })
    assert.equal(res.totalRevenue, 100_000)
  }

  // Nota tunai yang dibatalkan tidak masuk kas, bayar hutang tetap masuk
  {
    const res = await closing('2026-12-28', {
      sales: [sale('CASH', 40_000, 'CANCELLED')],
      debts: [debtEntry('PAYMENT', 20_000)],
    })
    assert.equal(res.expectedCash, 20_000)
  }

  // Nota QRIS lama masuk omzet, tapi bukan kas
  {
    const res = await closing('2026-12-28', {
      sales: [sale('CASH', 100_000), sale('QRIS', 30_000)],
      debts: [debtEntry('PAYMENT', 20_000)],
    })
    assert.equal(res.expectedCash, 120_000)
    assert.equal(res.totalRevenue, 130_000)
  }

  await closeBookTests()
  schemaTests()

  console.log('reports-closing: semua tes lulus')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
