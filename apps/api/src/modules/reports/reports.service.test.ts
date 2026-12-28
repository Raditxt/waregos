import { strict as assert } from 'node:assert'
import type { PrismaClient } from '@prisma/client'
import { ReportsService } from './reports.service'

type Sale = {
  invoiceNumber: string
  status: 'COMPLETED' | 'CANCELLED'
  paymentMethod: 'CASH' | 'DEBT' | 'QRIS'
  totalAmount: number
  createdAt: Date
  items: { quantity: number; buyPrice: number; subtotal: number }[]
}
type DebtEntry = { type: 'DEBT' | 'PAYMENT' | 'CANCEL'; amount: number; createdAt: Date }
type Where = Record<string, unknown>

// Penyaring baris seperti Prisma, sebatas yang dipakai laporan. Operator lain melempar error
// supaya tes tidak diam-diam lulus dengan filter yang diabaikan.
function matches(row: object, where: Where): boolean {
  return Object.entries(where).every(([key, cond]) => {
    const value = (row as Where)[key]
    if (typeof cond === 'string') return value === cond
    return Object.entries(cond as Record<string, Date>).every(([op, limit]) => {
      if (op === 'gte') return (value as Date) >= limit
      if (op === 'lte') return (value as Date) <= limit
      throw new Error(`Filter "${key}.${op}" belum didukung Prisma tiruan`)
    })
  })
}

function closing(day: string, data: { sales?: Sale[]; debts?: DebtEntry[] }) {
  const sales = data.sales ?? []
  const debts = data.debts ?? []
  const prisma = {
    transaction: {
      findMany: async ({ where }: { where: Where }) => sales.filter((s) => matches(s, where)),
      count: async ({ where }: { where: Where }) => sales.filter((s) => matches(s, where)).length,
      findFirst: async ({ where }: { where: Where }) =>
        sales
          .filter((s) => matches(s, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null,
    },
    debtTransaction: {
      aggregate: async ({ where }: { where: Where }) => {
        const rows = debts.filter((d) => matches(d, where))
        // Seperti Prisma: _sum bernilai null kalau tidak ada baris
        const amount = rows.length ? rows.reduce((sum, d) => sum + d.amount, 0) : null
        return { _count: rows.length, _sum: { amount } }
      },
    },
  }
  return new ReportsService(prisma as unknown as PrismaClient).getClosing(new Date(day))
}

const at = (iso: string) => new Date(iso)
const NOON = at('2026-12-28T12:00:00+08:00')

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

  console.log('reports-closing: semua tes lulus')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
