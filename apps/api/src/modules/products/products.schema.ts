import { z } from 'zod'

// Tanpa .default() di sini: di Zod 4 default tetap terisi walau field dibuat opsional lewat
// .partial(), jadi PATCH yang tidak mengirim minStock akan menimpanya kembali ke 5.
const productFields = z.object({
  name: z.string().min(1, { message: 'Nama produk wajib diisi' }).max(100),
  sku: z.string().optional(),
  barcode: z.string().optional(),
  categoryId: z.string().uuid({ message: 'Kategori tidak valid' }).optional(),
  unitId: z.string().uuid({ message: 'Satuan wajib dipilih' }),

  buyPrice: z.number().positive({ message: 'Harga beli harus lebih dari 0' }),

  sellPrice: z.number().positive({ message: 'Harga jual harus lebih dari 0' }),

  stock: z
    .number()
    .int()
    .min(0, { message: 'Stok tidak boleh negatif' }),

  minStock: z.number().int().min(0),

  expiryDate: z.string().date().optional(),

  expiryAlertDays: z.number().int().min(1),
})

export const createProductSchema = productFields.extend({
  stock: productFields.shape.stock.default(0),
  minStock: productFields.shape.minStock.default(5),
  expiryAlertDays: productFields.shape.expiryAlertDays.default(7),
})

export const updateProductSchema = productFields
  .omit({ stock: true, buyPrice: true })
  .partial()

export const productQuerySchema = z.object({
  page: z.string().optional(),
  limit: z.string().optional(),
  search: z.string().optional(),
  categoryId: z.string().optional(),
  lowStock: z.string().optional(),
})

export type CreateProductInput = z.infer<typeof createProductSchema>
export type UpdateProductInput = z.infer<typeof updateProductSchema>
export type ProductQueryInput = z.infer<typeof productQuerySchema>