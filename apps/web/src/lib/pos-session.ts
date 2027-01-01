import type { CartLine } from './cart'

// Keranjang POS di sessionStorage, supaya tahan muat ulang dan pindah menu. Satu per pengguna.

export type PaymentMethod = 'CASH' | 'DEBT'

export interface PosSession {
  cart: CartLine[]
  paymentMethod: PaymentMethod
  paidAmount: string
  customerName: string
  // Kunci idempotensi percobaan bayar terakhir dan isi keranjang yang memakainya
  attempt: { key: string; fingerprint: string } | null
  // Pembayaran sudah dikirim tapi hasilnya belum diketahui
  uncertain: boolean
}

const storageKey = (userId: string): string => `waregos_pos:${userId}`

export function savePosSession(userId: string, session: PosSession): void {
  try {
    if (session.cart.length === 0) {
      sessionStorage.removeItem(storageKey(userId))
      return
    }
    // Modal tidak boleh tertinggal di browser; admin mengambilnya lagi dari API
    const cart = session.cart.map((line) => ({ ...line, buyPrice: undefined }))
    sessionStorage.setItem(storageKey(userId), JSON.stringify({ ...session, cart }))
  } catch {
    // Penyimpanan penuh atau diblokir: POS tetap jalan, hanya tidak tahan muat ulang
  }
}

/** Baris yang dipulihkan selalu ber-`buyPrice` null. */
export function loadPosSession(userId: string): PosSession | null {
  try {
    const raw = sessionStorage.getItem(storageKey(userId))
    const session = raw ? (JSON.parse(raw) as PosSession) : null
    if (!session || !Array.isArray(session.cart)) return null
    return { ...session, cart: session.cart.map((line) => ({ ...line, buyPrice: null })) }
  } catch {
    return null
  }
}

/** Keranjang yang belum pasti tersimpan dipertahankan sampai pemiliknya masuk lagi. */
export function clearSessionOnLogout(userId: string): void {
  if (loadPosSession(userId)?.uncertain) return
  try {
    sessionStorage.removeItem(storageKey(userId))
  } catch {
    // Penyimpanan diblokir: tidak ada yang perlu dihapus
  }
}
