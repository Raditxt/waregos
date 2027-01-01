import { AxiosError } from 'axios'
import { isServerUnreachable } from './api'

// Batas kerja transaksi di API 25 detik (5 menunggu koneksi + 20 berjalan)
export const CHECKOUT_TIMEOUT_MS = 30_000

// UNCERTAIN = server mungkin sudah menyimpan. Hanya boleh diulang dengan kunci dan isi yang sama.
export type SaleOutcome<T> =
  | { kind: 'SAVED'; sale: T }
  | { kind: 'REJECTED' | 'UNCERTAIN'; error: unknown }

// Server menolak isi transaksinya (stok, harga, data), bukan pengirimnya atau waktunya
const isSaleRejection = (error: unknown): boolean =>
  error instanceof AxiosError && [400, 404, 409, 422].includes(error.response?.status ?? 0)

/**
 * Mengirim satu penjualan. `uncertain` = kiriman sebelumnya belum pasti tersimpan.
 *
 * Penolakan pertama belum bisa dipercaya: API mencari kunci dulu, baru membaca stok. Kalau kiriman
 * lain berkunci sama tersimpan di antara keduanya, jawabannya "stok tidak cukup" padahal
 * penjualannya masuk. Kiriman sekali lagi pasti menemukan kunci itu. Ini juga berlaku di bayar
 * pertama, karena browser bisa mengirim ulang POST sendiri saat koneksi putus.
 */
export async function submitSale<T>(
  send: () => Promise<T>,
  uncertain: boolean
): Promise<SaleOutcome<T>> {
  try {
    return { kind: 'SAVED', sale: await send() }
  } catch (error) {
    if (!isSaleRejection(error)) {
      return { kind: uncertain || isServerUnreachable(error) ? 'UNCERTAIN' : 'REJECTED', error }
    }
  }
  try {
    return { kind: 'SAVED', sale: await send() }
  } catch (error) {
    return { kind: isSaleRejection(error) ? 'REJECTED' : 'UNCERTAIN', error }
  }
}
