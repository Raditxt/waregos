// ============================================
// ZONA WAKTU TOKO
// Batas "hari" dan "bulan" mengikuti jam toko (WITA, UTC+8, tanpa DST),
// bukan jam server. Hanya memakai aritmetika UTC, jadi hasilnya sama
// di server dengan zona waktu apa pun.
// ============================================
const SHOP_UTC_OFFSET_MS = 8 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

// Tanggal kalender di zona toko, format YYYY-MM-DD
export function shopDateString(date: Date): string {
  return new Date(date.getTime() + SHOP_UTC_OFFSET_MS).toISOString().slice(0, 10)
}

function shopParts(date: Date) {
  const [y, m, d] = shopDateString(date).split('-').map(Number)
  return { y, m, d }
}

export function startOfDay(date: Date): Date {
  const { y, m, d } = shopParts(date)
  return new Date(Date.UTC(y, m - 1, d) - SHOP_UTC_OFFSET_MS)
}

export function endOfDay(date: Date): Date {
  return new Date(startOfDay(date).getTime() + DAY_MS - 1)
}

// Tanggal yang boleh ditutup lewat Tutup Buku: hari ini dan kemarin (ADR 0011).
// Dipakai API untuk menolak dan web untuk menyembunyikan form.
export function isClosableDate(date: string, now: Date): boolean {
  return date === shopDateString(now) || date === shopDateString(new Date(now.getTime() - DAY_MS))
}

export function startOfMonth(date: Date): Date {
  const { y, m } = shopParts(date)
  return new Date(Date.UTC(y, m - 1, 1) - SHOP_UTC_OFFSET_MS)
}

export function endOfMonth(date: Date): Date {
  const { y, m } = shopParts(date)
  return new Date(Date.UTC(y, m, 1) - SHOP_UTC_OFFSET_MS - 1)
}

// ============================================
// INVOICE NUMBER GENERATOR
// Format: TRX-20261011-3FA91C0D (tanggal WITA + 8 karakter acak).
// 8 hex = 4,3 miliar kemungkinan, jadi bentrok praktis mustahil.
// Kolom invoice_number tetap @unique sebagai pengaman terakhir.
// ============================================
export function generateInvoiceNumber(prefix: 'TRX' | 'PRC'): string {
  const date = shopDateString(new Date()).replace(/-/g, '')
  const suffix = Math.floor(Math.random() * 0x100000000)
    .toString(16)
    .toUpperCase()
    .padStart(8, '0')
  return `${prefix}-${date}-${suffix}`
}

// ============================================
// MODAL RATA-RATA BERGERAK (ADR 0001, ADR 0009 keputusan 8)
// `subtotal` adalah total baris di nota, `quantity` jumlah satuan dasar. Dibulatkan sekali
// di akhir. API menghitungnya di SQL (purchases.service.ts); rumus di dua tempat ini harus sama.
// ============================================
export function movingAverageCost(input: {
  stock: number
  cost: number | null
  quantity: number
  subtotal: number
}): number {
  const { stock, cost, quantity, subtotal } = input
  const useOldStock = stock > 0 && cost !== null
  const valueSen = Math.round(subtotal * 100) + (useOldStock ? stock * Math.round(cost * 100) : 0)
  const totalQuantity = quantity + (useOldStock ? stock : 0)
  return Math.round(valueSen / totalQuantity) / 100
}

// ============================================
// PAGINATION HELPER
// ============================================
export function getPaginationParams(query: { page?: string; limit?: string }) {
  const page = Math.max(1, parseInt(query.page ?? '1'))
  const limit = Math.min(100, Math.max(1, parseInt(query.limit ?? '20')))
  const skip = (page - 1) * limit
  return { page, limit, skip }
}

// ============================================
// BATAS INPUT
// Dipakai API (validasi Zod) dan web (pesan sebelum mengirim), supaya tidak beda.
// Keranjang toko kelontong jarang lebih dari beberapa puluh produk; 200 memberi
// ruang longgar dan badan request tetap kecil (sekitar 20 KB).
// ============================================
export const MAX_TRANSACTION_ITEMS = 200
// Satu nota pembelian atau saldo awal. Satu produk bisa beberapa baris (beda kedaluwarsa).
// Stok awal yang lebih besar dipecah menjadi beberapa nota.
export const MAX_PURCHASE_ITEMS = 200
