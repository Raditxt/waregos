import { PrismaClient, Prisma, ProductPackage } from '@prisma/client'
import { CreatePackageInput, UpdatePackageInput } from './packages.schema'
import { assertBarcodeFree, lockBarcodes, normalizeBarcode } from '../../shared/barcode'

export class PackageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PackageError'
  }
}

export class PackageNotFoundError extends Error {
  constructor(readonly resource: 'Produk' | 'Kemasan') {
    super(`${resource} tidak ditemukan`)
    this.name = 'PackageNotFoundError'
  }
}

const TX_OPTIONS = { maxWait: 5000, timeout: 20000 }

export function formatPackage(p: ProductPackage) {
  return {
    id: p.id,
    name: p.name,
    qtyPerPackage: p.qtyPerPackage,
    canBuy: p.canBuy,
    canSell: p.canSell,
    sellPrice: p.sellPrice !== null ? Number(p.sellPrice) : null,
    barcode: p.barcode,
  }
}

function assertPackageRules(p: { canBuy: boolean; canSell: boolean; sellPrice: number | null }) {
  if (!p.canBuy && !p.canSell) {
    throw new PackageError('Kemasan harus bisa dibeli atau dijual')
  }
  if (p.canSell && p.sellPrice === null) {
    throw new PackageError('Harga jual wajib diisi untuk kemasan yang dijual')
  }
}

export class PackagesService {
  constructor(private readonly prisma: PrismaClient) {}

  async create(productId: string, input: CreatePackageInput) {
    return this.prisma.$transaction(async (tx) => {
      await lockBarcodes(tx)
      const product = await this.findProduct(tx, productId)
      const sellPrice = input.sellPrice ?? null
      assertPackageRules({ ...input, sellPrice })

      const created = await tx.productPackage.create({
        data: {
          productId,
          name: input.name,
          qtyPerPackage: input.qtyPerPackage,
          canBuy: input.canBuy,
          canSell: input.canSell,
          sellPrice,
          barcode: await this.resolveBarcode(tx, input.barcode, product),
        },
      })
      return { package: formatPackage(created), productName: product.name }
    }, TX_OPTIONS)
  }

  async update(productId: string, packageId: string, input: UpdatePackageInput) {
    return this.prisma.$transaction(async (tx) => {
      await lockBarcodes(tx)
      const product = await this.findProduct(tx, productId)
      const existing = await this.findPackage(tx, productId, packageId)
      const before = formatPackage(existing)

      if (input.qtyPerPackage !== undefined && input.qtyPerPackage !== before.qtyPerPackage) {
        throw new PackageError(
          'Isi kemasan tidak bisa diubah. Hapus kemasan ini, lalu buat yang baru.'
        )
      }
      assertPackageRules({
        canBuy: input.canBuy ?? before.canBuy,
        canSell: input.canSell ?? before.canSell,
        sellPrice: input.sellPrice === undefined ? before.sellPrice : input.sellPrice,
      })

      const updated = await tx.productPackage.update({
        where: { id: packageId },
        data: {
          name: input.name,
          canBuy: input.canBuy,
          canSell: input.canSell,
          sellPrice: input.sellPrice,
          ...(input.barcode !== undefined && {
            barcode: await this.resolveBarcode(tx, input.barcode, product, packageId),
          }),
        },
      })
      return {
        package: formatPackage(updated),
        productName: product.name,
        oldSellPrice: before.sellPrice,
      }
    }, TX_OPTIONS)
  }

  // Soft delete: riwayat jual dan beli merujuk baris ini. Barcode dilepas supaya
  // kemasan pengganti bisa memakainya.
  async deactivate(productId: string, packageId: string) {
    return this.prisma.$transaction(async (tx) => {
      await lockBarcodes(tx)
      const product = await this.findProduct(tx, productId)
      const existing = await this.findPackage(tx, productId, packageId)
      await tx.productPackage.update({
        where: { id: packageId },
        data: { isActive: false, barcode: null },
      })
      return { package: formatPackage(existing), productName: product.name }
    }, TX_OPTIONS)
  }

  // Barcode box yang sama dengan barcode pcs produknya sendiri dianggap tidak ada (ADR 0009, keputusan 3)
  private async resolveBarcode(
    tx: Prisma.TransactionClient,
    input: string | null | undefined,
    product: { barcode: string | null },
    packageId?: string
  ): Promise<string | null> {
    const barcode = normalizeBarcode(input)
    if (barcode === null || barcode === product.barcode) return null
    await assertBarcodeFree(tx, barcode, { packageId })
    return barcode
  }

  private async findProduct(tx: Prisma.TransactionClient, id: string) {
    const product = await tx.product.findFirst({
      where: { id, isActive: true },
      select: { name: true, barcode: true },
    })
    if (!product) throw new PackageNotFoundError('Produk')
    return product
  }

  private async findPackage(tx: Prisma.TransactionClient, productId: string, id: string) {
    const pkg = await tx.productPackage.findFirst({ where: { id, productId, isActive: true } })
    if (!pkg) throw new PackageNotFoundError('Kemasan')
    return pkg
  }
}
