import { z } from 'zod'

const packageFields = {
  name: z
    .string({ message: 'Nama kemasan wajib diisi' })
    .trim()
    .min(1, { message: 'Nama kemasan wajib diisi' })
    .max(50, { message: 'Nama kemasan maksimal 50 karakter' }),
  qtyPerPackage: z
    .number({ message: 'Isi kemasan wajib diisi dengan angka' })
    .int({ message: 'Isi kemasan harus bilangan bulat' })
    .min(2, { message: 'Isi kemasan minimal 2' })
    .max(100_000, { message: 'Isi kemasan terlalu besar' }),
  canBuy: z.boolean({ message: 'Tentukan apakah kemasan bisa dibeli' }),
  canSell: z.boolean({ message: 'Tentukan apakah kemasan bisa dijual' }),
  sellPrice: z
    .number({ message: 'Harga jual harus berupa angka' })
    .min(0.01, { message: 'Harga jual harus lebih dari 0' })
    .max(1_000_000_000, { message: 'Harga jual terlalu besar' })
    .nullish(),
  barcode: z.string({ message: 'Barcode tidak valid' }).trim().max(100, { message: 'Barcode maksimal 100 karakter' }).nullish(),
}

// Aturan antarfield (canBuy/canSell/sellPrice) diperiksa di service, karena PATCH
// harus menilainya pada data gabungan lama + baru.
export const createPackageSchema = z.object(packageFields)
// Isi terkunci setelah dibuat (ADR 0009, keputusan 2). Batas nilainya tidak diperiksa di sini
// supaya semua isi yang berbeda mendapat satu pesan yang sama dari service.
export const updatePackageSchema = createPackageSchema
  .extend({ qtyPerPackage: z.number({ message: 'Isi kemasan wajib diisi dengan angka' }) })
  .partial()

export type CreatePackageInput = z.infer<typeof createPackageSchema>
export type UpdatePackageInput = z.infer<typeof updatePackageSchema>
