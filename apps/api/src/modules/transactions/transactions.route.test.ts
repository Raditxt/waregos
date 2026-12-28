import { strict as assert } from 'node:assert'
import Fastify from 'fastify'
import { Prisma } from '@prisma/client'
import { transactionsRoutes } from './transactions.route'

// Skenario 21 tiket 08: nomor nota tercatat di audit log pembatalan.
// Prisma tiruan sebatas yang dipakai PATCH /:id/cancel.
type Note = { id: string; invoiceNumber: string; status: string; debt?: number; paid?: number }

async function cancel(note: Note | null, id = note?.id ?? 'tidak-ada') {
  const logs: Prisma.ActivityLogUncheckedCreateInput[] = []
  const reversals: { notes: string }[] = []
  const debt = note?.debt ? { customerName: 'Sari', amount: note.debt, type: 'DEBT' } : null
  const prisma = {
    $transaction: (run: (tx: unknown) => Promise<unknown>) => run(prisma),
    $executeRaw: async () => 1,
    transaction: {
      updateMany: async () => ({ count: note?.status === 'COMPLETED' ? 1 : 0 }),
      findUnique: async () => note,
      findUniqueOrThrow: async () => note,
    },
    debtTransaction: {
      findFirst: async () => debt,
      findMany: async () => [debt, { type: 'PAYMENT', amount: note?.paid ?? 0 }],
      create: async ({ data }: { data: { notes: string } }) => reversals.push(data),
    },
    transactionItem: { findMany: async () => [] },
    stockMovement: { createMany: async () => ({ count: 0 }) },
    activityLog: {
      create: async ({ data }: { data: Prisma.ActivityLogUncheckedCreateInput }) => logs.push(data),
    },
  }

  const app = Fastify()
  app.decorate('prisma', prisma as never)
  app.decorate('authenticate', async () => {})
  app.decorate('adminOnly', async (request) => {
    request.user = { sub: 'admin', role: 'ADMIN' } as never
  })
  await app.register(transactionsRoutes)
  const res = await app.inject({ method: 'PATCH', url: `/${id}/cancel` })
  await app.close()
  return { status: res.statusCode, logs, reversals }
}

async function main() {
  // Nota tunai
  {
    const res = await cancel({ id: 'a', invoiceNumber: 'TRX-TUNAI', status: 'COMPLETED' })
    assert.equal(res.status, 200)
    assert.equal(res.logs.length, 1)
    assert.equal(res.logs[0].action, 'CANCEL_TRANSACTION')
    assert.deepEqual(res.logs[0].details, { invoiceNumber: 'TRX-TUNAI' })
  }

  // Nota hutang: entri pembalik tetap menyebut nomor nota
  {
    const res = await cancel({ id: 'b', invoiceNumber: 'TRX-HUTANG', status: 'COMPLETED', debt: 40_000 })
    assert.equal(res.status, 200)
    assert.deepEqual(res.logs[0].details, { invoiceNumber: 'TRX-HUTANG' })
    assert.equal(res.reversals[0].notes, 'Pembatalan transaksi TRX-HUTANG')
  }

  // Pembatalan yang gagal tidak dicatat
  for (const note of [
    null,
    { id: 'c', invoiceNumber: 'TRX-BATAL', status: 'CANCELLED' },
    { id: 'd', invoiceNumber: 'TRX-DIBAYAR', status: 'COMPLETED', debt: 40_000, paid: 10_000 },
  ]) {
    const res = await cancel(note)
    assert.equal(res.status, 400)
    assert.equal(res.logs.length, 0)
  }

  console.log('transactions-cancel: semua tes lulus')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
