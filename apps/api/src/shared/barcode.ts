import { Prisma } from '@prisma/client'

export class BarcodeTakenError extends Error {
  constructor(owner: string) {
    super(`Barcode sudah dipakai ${owner}`)
    this.name = 'BarcodeTakenError'
  }
}

export const normalizeBarcode = (barcode: string | null | undefined): string | null =>
  barcode?.trim() || null

// "Obat nyamuk (Box isi 5)"
export const packageLabel = (productName: string, packageName: string, qtyPerPackage: number) =>
  `${productName} (${packageName} isi ${qtyPerPackage})`

// Barcode unik lintas products dan product_packages (ADR 0009, keputusan 3). Unique index hanya
// menjaga per tabel, jadi semua penyimpan barcode antre di satu kunci SEBELUM memeriksa.
// Bentuk dua angka memakai ruang kunci terpisah dari lockCustomer (satu angka).
export async function lockBarcodes(tx: Prisma.TransactionClient) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(9, 3)`
}

// Panggil setelah lockBarcodes, di transaksi yang sama. Baris nonaktif ikut diperiksa karena
// barcode-nya masih menempati unique index.
export async function assertBarcodeFree(
  tx: Prisma.TransactionClient,
  barcode: string,
  self: { productId?: string; packageId?: string } = {}
) {
  const product = await tx.product.findUnique({
    where: { barcode },
    select: { id: true, name: true, isActive: true },
  })
  if (product && product.id !== self.productId) {
    throw new BarcodeTakenError(product.isActive ? product.name : `${product.name} (nonaktif)`)
  }

  const pkg = await tx.productPackage.findUnique({
    where: { barcode },
    select: { id: true, name: true, qtyPerPackage: true, product: { select: { name: true } } },
  })
  if (pkg && pkg.id !== self.packageId) {
    throw new BarcodeTakenError(packageLabel(pkg.product.name, pkg.name, pkg.qtyPerPackage))
  }
}
