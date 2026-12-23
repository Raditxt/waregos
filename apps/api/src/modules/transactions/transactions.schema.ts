import { z } from 'zod'
import { MAX_TRANSACTION_ITEMS } from '@waregos/utils'

export const transactionItemSchema = z.object({
  productId: z.string().uuid({ message: 'Produk tidak valid' }),
  // Kosong = satuan dasar. Kalau diisi, quantity adalah jumlah kemasan (ADR 0009).
  packageId: z.string().uuid({ message: 'Kemasan tidak valid' }).nullish(),
  quantity: z.number().int().positive({ message: 'Jumlah harus lebih dari 0' }),
  // Harga selalu dari database. Nilai ini hanya untuk mendeteksi harga yang berubah.
  sellPrice: z.number().positive({ message: 'Harga jual harus lebih dari 0' }).optional(),
})

export const createTransactionSchema = z.object({
  items: z
    .array(transactionItemSchema)
    .min(1, { message: 'Transaksi harus memiliki minimal 1 item' })
    .max(MAX_TRANSACTION_ITEMS, {
      message: `Satu transaksi maksimal ${MAX_TRANSACTION_ITEMS} produk`,
    }),
  // QRIS dan TRANSFER ditolak: tidak dipakai di v1. Enum database tetap menyimpannya untuk data lama.
  paymentMethod: z.enum(['CASH', 'DEBT'], { message: 'Metode pembayaran tidak valid' }),
  paidAmount: z.number().min(0, { message: 'Jumlah bayar tidak boleh negatif' }),
  customerName: z.string().optional(),
  notes: z.string().optional(),
  idempotencyKey: z.string().uuid({ message: 'Kunci transaksi tidak valid' }).optional(),
})

export const transactionQuerySchema = z.object({
  page: z.string().optional(),
  limit: z.string().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  status: z.enum(['COMPLETED', 'CANCELLED', 'REFUNDED']).optional(),
})

export type CreateTransactionInput = z.infer<typeof createTransactionSchema>
export type TransactionQueryInput = z.infer<typeof transactionQuerySchema>