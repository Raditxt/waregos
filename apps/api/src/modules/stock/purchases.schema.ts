import { z } from 'zod'
import { MAX_PURCHASE_ITEMS } from '@waregos/utils'
import { parseExpiry } from '../../shared/expiry'

export const MAX_LINE_QUANTITY = 1_000_000

// Baris satuan dasar: quantity. Baris kemasan: packageId + packageQuantity, tanpa quantity,
// dan buyPrice adalah harga per kemasan sesuai nota (ADR 0009).
const purchaseItemFields = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().positive().max(MAX_LINE_QUANTITY).optional(),
  packageId: z.string().uuid({ message: 'Kemasan tidak valid' }).nullish(),
  packageQuantity: z
    .number({ message: 'Jumlah kemasan harus berupa angka' })
    .int({ message: 'Jumlah kemasan harus bilangan bulat' })
    .positive({ message: 'Jumlah kemasan harus lebih dari 0' })
    .max(MAX_LINE_QUANTITY, { message: 'Jumlah kemasan terlalu besar' })
    .nullish(),
  buyPrice: z.number().positive().max(1_000_000_000),
  expiryDate: z
    .string()
    .refine((v) => parseExpiry(v) !== null, {
      message: 'Kedaluwarsa harus berformat YYYY-MM atau YYYY-MM-DD yang valid',
    })
    .optional(),
})

export const purchaseItemSchema = purchaseItemFields.superRefine((item, ctx) => {
  const fail = (path: string, message: string) =>
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message })

  if (item.packageId) {
    if (!item.packageQuantity) fail('packageQuantity', 'Jumlah kemasan wajib diisi')
    if (item.quantity !== undefined) {
      fail('quantity', 'Baris kemasan memakai jumlah kemasan, bukan jumlah satuan')
    }
  } else {
    if (item.quantity === undefined) fail('quantity', 'Jumlah wajib diisi')
    if (item.packageQuantity) fail('packageQuantity', 'Jumlah kemasan hanya untuk baris kemasan')
  }
})

export const createPurchaseSchema = z
  .object({
    kind: z.enum(['PURCHASE', 'OPENING']).default('PURCHASE'),
    supplierId: z.string().uuid().optional(),
    supplierName: z.string().trim().min(1).max(100).optional(),
    supplierRef: z.string().trim().min(1).max(50).optional(),
    items: z
      .array(purchaseItemSchema)
      .min(1)
      .max(MAX_PURCHASE_ITEMS, { message: `Satu nota maksimal ${MAX_PURCHASE_ITEMS} baris` }),
    notes: z.string().trim().max(500).optional(),
    purchasedAt: z.string().datetime({ offset: true }).optional(),
  })
  .refine(
    (d) =>
      d.kind !== 'OPENING' ||
      (!d.supplierId && !d.supplierName && !d.supplierRef && !d.purchasedAt),
    {
      message: 'Saldo awal tidak memakai supplier, nomor nota, atau tanggal pembelian',
      path: ['kind'],
    }
  )

export const purchaseQuerySchema = z.object({
  page: z.string().optional(),
  limit: z.string().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  kind: z.enum(['PURCHASE', 'OPENING']).optional(),
})

export type CreatePurchaseInput = z.infer<typeof createPurchaseSchema>
export type PurchaseQueryInput = z.infer<typeof purchaseQuerySchema>