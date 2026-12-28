import { FastifyInstance } from 'fastify';
import { PriceChangedError, TransactionsService } from './transactions.service';
import { ActivityService } from '../audit/audit.service';
import { createTransactionSchema, transactionQuerySchema } from './transactions.schema';
import { JwtPayload } from '@waregos/types';
import { Prisma } from '@prisma/client';
import { ok, validationError, badRequest, notFound } from '../../shared/response';

export async function transactionsRoutes(app: FastifyInstance) {
  const service = new TransactionsService(app.prisma);
  const activityService = new ActivityService(app.prisma);

  // GET /api/transactions
  app.get('/', {
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    const { role } = request.user as JwtPayload;
    const query = transactionQuerySchema.parse(request.query);
    const result = await service.findAll(query, role);
    return reply.send({ success: true, data: result.data, meta: result.meta });
  });

  // GET /api/transactions/:id
  app.get('/:id', {
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { role } = request.user as JwtPayload;
    const trx = await service.findById(id, role);
    if (!trx) {
      return reply.code(404).send(notFound('Transaksi'));
    }
    return reply.send(ok(trx));
  });

  // POST /api/transactions
  app.post('/', {
    preHandler: [app.authenticate],
  }, async (request, reply) => {
    const result = createTransactionSchema.safeParse(request.body);
    if (!result.success) {
      return reply.code(400).send(validationError(result.error.issues[0].message));
    }

    try {
      const payload = request.user as JwtPayload;
      const { trx, replayed } = await service.create(result.data, payload.sub, payload.role);

      // Replay bukan transaksi baru, jangan dicatat dua kali di audit log
      if (!replayed) {
        await activityService.log({
          userId: payload.sub,
          action: 'CREATE_TRANSACTION',
          entityType: 'transaction',
          entityId: trx.id,
          details: { invoiceNumber: trx.invoiceNumber, totalAmount: trx.totalAmount } as Prisma.InputJsonValue,
          ipAddress: request.ip,
        });
      }

      return reply.code(replayed ? 200 : 201).send(ok(trx));
    } catch (err: unknown) {
      if (err instanceof PriceChangedError) {
        return reply
          .code(409)
          .send({ ...badRequest(err.message, 'PRICE_CHANGED'), changes: err.changes });
      }
      const message = err instanceof Error ? err.message : 'Terjadi kesalahan';
      return reply.code(400).send(badRequest(message, 'TRANSACTION_FAILED'));
    }
  });

  // PATCH /api/transactions/:id/cancel
  app.patch('/:id/cancel', {
    preHandler: [app.adminOnly],
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const payload = request.user as JwtPayload;
      const { invoiceNumber } = await service.cancel(id, payload.sub);

      // Log aktivitas
      await activityService.log({
        userId: payload.sub,
        action: 'CANCEL_TRANSACTION',
        entityType: 'transaction',
        entityId: id,
        details: { invoiceNumber },
        ipAddress: request.ip,
      });

      return reply.send(ok(null, 'Transaksi berhasil dibatalkan'));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Terjadi kesalahan';
      return reply.code(400).send(badRequest(message, 'CANCEL_FAILED'));
    }
  });
}