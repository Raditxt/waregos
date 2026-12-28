import { z } from 'zod'

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
export const DATE_MESSAGE = 'Tanggal harus berformat YYYY-MM-DD'

// Tanggal kalender yang benar-benar ada: 2026-02-30 ditolak
export function isCalendarDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false
  const date = new Date(value)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export const closeBookSchema = z.object({
  date: z.string({ message: DATE_MESSAGE }).refine(isCalendarDate, { message: DATE_MESSAGE }),
  // Angka yang tampil di layar, hanya pembanding (ADR 0011)
  expectedCash: z
    .number({ message: 'Kas sistem wajib dikirim' })
    .min(0, { message: 'Kas sistem tidak boleh negatif' }),
  actualCash: z
    .number({ message: 'Kas aktual wajib diisi' })
    .int({ message: 'Kas aktual harus bilangan bulat' })
    .min(0, { message: 'Kas aktual tidak boleh negatif' })
    .max(1_000_000_000, { message: 'Kas aktual maksimal Rp1.000.000.000' }),
  notes: z.string({ message: 'Catatan harus berupa teks' }).trim().max(500, { message: 'Catatan maksimal 500 karakter' }).nullish(),
})

export type CloseBookInput = z.infer<typeof closeBookSchema>
