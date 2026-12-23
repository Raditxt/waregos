import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { Prisma } from '@prisma/client'
import { JwtPayload } from '@waregos/types'
import { ActivityAction, ActivityService } from '../audit/audit.service'
import { PackageError, PackageNotFoundError, PackagesService, formatPackage } from './packages.service'
import { createPackageSchema, updatePackageSchema } from './packages.schema'
import { BarcodeTakenError } from '../../shared/barcode'
import { ok, validationError, notFound, badRequest } from '../../shared/response'

type PackageDto = ReturnType<typeof formatPackage>

// Didaftarkan di bawah /api/products. Membaca kemasan lewat GET produk.
export async function packagesRoutes(app: FastifyInstance) {
  const service = new PackagesService(app.prisma)
  const activityService = new ActivityService(app.prisma)

  const log = (
    request: FastifyRequest,
    action: ActivityAction,
    result: { package: PackageDto; productName: string },
    prices: { oldSellPrice: number | null; newSellPrice: number | null }
  ) =>
    activityService.log({
      userId: (request.user as JwtPayload).sub,
      action,
      entityType: 'package',
      entityId: result.package.id,
      details: {
        productName: result.productName,
        packageName: result.package.name,
        qtyPerPackage: result.package.qtyPerPackage,
        ...prices,
      } as Prisma.InputJsonValue,
      ipAddress: request.ip,
    })

  // Error tak terduga diteruskan ke penangan global
  const sendError = (reply: FastifyReply, err: unknown) => {
    if (err instanceof PackageNotFoundError) return reply.code(404).send(notFound(err.resource))
    if (err instanceof BarcodeTakenError) {
      return reply.code(400).send(badRequest(err.message, 'BARCODE_TAKEN'))
    }
    if (err instanceof PackageError) {
      return reply.code(400).send(badRequest(err.message, 'PACKAGE_FAILED'))
    }
    throw err
  }

  // POST /api/products/:id/packages
  app.post('/:id/packages', { preHandler: [app.adminOnly] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = createPackageSchema.safeParse(request.body)
    if (!input.success) {
      return reply.code(400).send(validationError(input.error.errors[0].message))
    }
    try {
      const result = await service.create(id, input.data)
      await log(request, 'CREATE_PACKAGE', result, {
        oldSellPrice: null,
        newSellPrice: result.package.sellPrice,
      })
      return reply.code(201).send(ok(result.package))
    } catch (err: unknown) {
      return sendError(reply, err)
    }
  })

  // PATCH /api/products/:id/packages/:packageId
  app.patch('/:id/packages/:packageId', { preHandler: [app.adminOnly] }, async (request, reply) => {
    const { id, packageId } = request.params as { id: string; packageId: string }
    const input = updatePackageSchema.safeParse(request.body)
    if (!input.success) {
      return reply.code(400).send(validationError(input.error.errors[0].message))
    }
    try {
      const result = await service.update(id, packageId, input.data)
      await log(request, 'UPDATE_PACKAGE', result, {
        oldSellPrice: result.oldSellPrice,
        newSellPrice: result.package.sellPrice,
      })
      return reply.send(ok(result.package))
    } catch (err: unknown) {
      return sendError(reply, err)
    }
  })

  // DELETE /api/products/:id/packages/:packageId
  app.delete('/:id/packages/:packageId', { preHandler: [app.adminOnly] }, async (request, reply) => {
    const { id, packageId } = request.params as { id: string; packageId: string }
    try {
      const result = await service.deactivate(id, packageId)
      await log(request, 'DELETE_PACKAGE', result, {
        oldSellPrice: result.package.sellPrice,
        newSellPrice: null,
      })
      return reply.send(ok(null, 'Kemasan berhasil dihapus'))
    } catch (err: unknown) {
      return sendError(reply, err)
    }
  })
}
