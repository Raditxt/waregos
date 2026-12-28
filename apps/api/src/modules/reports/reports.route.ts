import { FastifyInstance } from 'fastify'
import { JwtPayload } from '@waregos/types'
import { ClosingError, ReportsService } from './reports.service'
import { closeBookSchema, DATE_MESSAGE, isCalendarDate } from './reports.schema'
import { ActivityService } from '../audit/audit.service'
import { badRequest, ok, validationError } from '../../shared/response'

function parseDate(value: string | undefined): Date | null {
  if (value === undefined) return new Date()
  return isCalendarDate(value) ? new Date(value) : null
}

function parseLimit(value: string | undefined, fallback: number, max: number): number {
  const n = Number.parseInt(value ?? '', 10)
  if (!Number.isInteger(n) || n < 1) return fallback
  return Math.min(n, max)
}

export async function reportsRoutes(app: FastifyInstance) {
  const service = new ReportsService(app.prisma)
  const activityService = new ActivityService(app.prisma)

  app.get('/summary', {
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    const { date } = request.query as { date?: string }
    const target = parseDate(date)
    if (!target) {
      return reply.code(400).send(validationError(DATE_MESSAGE))
    }
    const data = await service.getDailySummary(target)
    return reply.send(ok(data))
  })

  app.get('/closing', {
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    const { date } = request.query as { date?: string }
    const target = parseDate(date)
    if (!target) {
      return reply.code(400).send(validationError(DATE_MESSAGE))
    }
    const data = await service.getClosing(target)
    return reply.send(ok(data))
  })

  // Tutup Buku: simpan hasil hitung kas (ADR 0011)
  app.post('/closing', {
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    const result = closeBookSchema.safeParse(request.body)
    if (!result.success) {
      return reply.code(400).send(validationError(result.error.issues[0].message))
    }

    try {
      const payload = request.user as JwtPayload
      const closing = await service.closeBook(result.data, payload.sub)

      await activityService.log({
        userId: payload.sub,
        action: 'CLOSE_BOOK',
        entityType: 'daily_closing',
        entityId: closing.id,
        details: {
          date: result.data.date,
          expectedCash: closing.expectedCash,
          actualCash: closing.actualCash,
        },
        ipAddress: request.ip,
      })

      return reply.code(201).send(ok(closing, 'Hasil hitung kas tersimpan'))
    } catch (err: unknown) {
      if (!(err instanceof ClosingError)) throw err
      const body = badRequest(err.message, err.code)
      return err.code === 'CASH_CHANGED'
        ? reply.code(409).send({ ...body, expectedCash: err.expectedCash })
        : reply.code(400).send(body)
    }
  })

  app.get('/monthly', {
    preHandler: [app.adminOnly],
  }, async (request, reply) => {
    const { year, month } = request.query as { year?: string; month?: string }
    const now = new Date()
    const y = Number.parseInt(year ?? String(now.getFullYear()), 10)
    const m = Number.parseInt(month ?? String(now.getMonth() + 1), 10)
    if (!Number.isInteger(y) || y < 2000 || y > 2100 || !Number.isInteger(m) || m < 1 || m > 12) {
      return reply.code(400).send(validationError('Tahun atau bulan tidak valid'))
    }
    const data = await service.getMonthly(y, m)
    return reply.send(ok(data))
  })

  app.get('/top-products', {
    preHandler: [app.adminOnly],
  }, async (request, reply) => {
    const { limit, dateFrom, dateTo } = request.query as {
      limit?: string
      dateFrom?: string
      dateTo?: string
    }
    if ((dateFrom && !parseDate(dateFrom)) || (dateTo && !parseDate(dateTo))) {
      return reply.code(400).send(validationError(DATE_MESSAGE))
    }
    const data = await service.getTopProducts(parseLimit(limit, 10, 100), dateFrom, dateTo)
    return reply.send(ok(data))
  })

  app.get('/stock-movements', {
    preHandler: [app.adminOnly],
  }, async (request, reply) => {
    const { productId, limit } = request.query as {
      productId?: string
      limit?: string
    }
    const data = await service.getStockMovements(productId, parseLimit(limit, 50, 200))
    return reply.send(ok(data))
  })
}