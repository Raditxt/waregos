import { isClosableDate, shopDateString } from '@waregos/utils'
import { formatNumber } from './format'

export interface DailyClosing {
  id: string
  expectedCash: number
  actualCash: number
  difference: number
  notes: string | null
  userName: string
  createdAt: string
}

export interface ClosingCash {
  expectedCash: number
  byPaymentMethod: { CASH: { total: number } }
  // Kosong kalau API yang berjalan belum mengirim field ini
  debtPayments?: { count: number; total: number }
  // Terbaru dulu. Kosong kalau API dikembalikan ke versi sebelum Tutup Buku disimpan
  closings?: DailyClosing[]
}

export const MAX_CLOSING_NOTE = 500
const MAX_ACTUAL_CASH = 1_000_000_000

// Dihitung dalam sen supaya tidak membawa sisa pembulatan float
const subtract = (a: number, b: number) => (Math.round(a * 100) - Math.round(b * 100)) / 100

// Rincian "Kas tunai dari sistem" di Closing
export function cashRows(data: ClosingCash): { label: string; total: number }[] {
  const rows = [{ label: 'Penjualan tunai', total: data.byPaymentMethod.CASH.total }]
  if (data.debtPayments) rows.push({ label: 'Bayar hutang', total: data.debtPayments.total })
  return rows
}

// Perubahan kas sistem sejak Tutup Buku terbaru. 0 = tidak perlu peringatan
export function cashChangeSinceClosing(data: ClosingCash): number {
  const latest = data.closings?.[0]
  return latest ? subtract(data.expectedCash, latest.expectedCash) : 0
}

export interface CashCount {
  actualCash: number
  difference: number
}

const isNegative = (input: string) => input.trim().startsWith('-')

// Minus dipertahankan supaya ditolak dengan pesan, bukan tersimpan sebagai angka positif
export const formatCashInput = (input: string): string =>
  (isNegative(input) ? '-' : '') + formatNumber(input)

// Isian kas aktual, misalnya "550.000". Null = belum diisi; "0" adalah hitungan yang sah
export function readCashCount(input: string, expectedCash: number): CashCount | null {
  const digits = input.replace(/\D/g, '')
  if (!digits) return null
  const actualCash = isNegative(input) ? -Number(digits) : Number(digits)
  return { actualCash, difference: subtract(actualCash, expectedCash) }
}

// Benar kalau tanggal yang tampil adalah "hari ini" saat dipilih, tapi hari (WITA) sudah berganti.
// checkedOn = hari toko saat tanggal itu terakhir dipilih. Tanggal lampau yang sengaja dipilih
// selalu beda dari checkedOn, jadi tidak pernah dipertanyakan.
export function hasDayChanged(view: { date: string; checkedOn: string }, now: Date): boolean {
  return view.date === view.checkedOn && shopDateString(now) !== view.checkedOn
}

// Alasan tombol Tutup Buku mati, atau null kalau boleh ditekan
export function closeBookBlocker(
  form: { date: string; count: CashCount | null; notes: string },
  now: Date
): string | null {
  if (!isClosableDate(form.date, now)) return 'Tutup Buku hanya bisa untuk hari ini dan kemarin.'
  if (!form.count) return 'Isi kas aktual dulu.'
  if (form.count.actualCash < 0) return 'Kas aktual tidak boleh negatif.'
  if (form.count.actualCash > MAX_ACTUAL_CASH) return 'Kas aktual maksimal Rp1.000.000.000.'
  if (form.count.difference !== 0 && !form.notes.trim()) return 'Tulis catatan karena ada selisih.'
  return null
}
