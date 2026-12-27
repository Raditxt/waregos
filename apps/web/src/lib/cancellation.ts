import { shopDateString } from '@waregos/utils'
import type { TransactionDto } from '@waregos/types'

// ALLOWED = tombol batal; REPORT = tanpa tombol, lapor ke Raditya; NONE = tidak bisa dibatalkan
export type CancelOption = 'ALLOWED' | 'REPORT' | 'NONE'

// Aturan ini hanya dijaga di web: API menerima semua nota COMPLETED dari admin.
// Nota tunai hari lain tidak dibatalkan dari sini karena kas tanggal itu sudah dihitung.
export function cancelOption(
  note: Pick<TransactionDto, 'status' | 'paymentMethod' | 'createdAt'>,
  now: Date
): CancelOption {
  if (note.status !== 'COMPLETED') return 'NONE'
  if (note.paymentMethod === 'DEBT') return 'ALLOWED'
  if (note.paymentMethod !== 'CASH') return 'NONE'
  return shopDateString(new Date(note.createdAt)) === shopDateString(now) ? 'ALLOWED' : 'REPORT'
}
