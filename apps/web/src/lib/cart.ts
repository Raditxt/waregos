import { MAX_TRANSACTION_ITEMS } from '@waregos/utils'
import { isBelowCost, packageLabel, toSen, type ProductPackage } from './packages'

// Keranjang POS (ADR 0009, keputusan 7). Satu baris = pasangan (produk, kemasan),
// jadi "1 Box + 2 pcs" adalah dua baris. Semua fungsi mengembalikan keranjang baru.

export interface SaleProduct {
  id: string
  name: string
  sellPrice: number
  buyPrice: number | null
  stock: number
  unitSymbol: string
  packages: ProductPackage[]
}

export interface CartLine {
  productId: string
  // null = satuan dasar
  packageId: string | null
  name: string
  packageName: string | null
  qtyPerPackage: number
  unitSymbol: string
  // Harga per satuan yang dijual (per kemasan untuk baris kemasan)
  sellPrice: number
  // Modal per satuan dasar; null untuk kasir
  buyPrice: number | null
  // Stok produk dalam satuan dasar, saat terakhir dimuat
  stock: number
  // Jumlah satuan yang dijual (jumlah Box untuk baris Box), bukan satuan dasar
  quantity: number
  // Diisi kalau harga berubah sejak baris ditambahkan; barisnya ditandai di keranjang
  previousPrice?: number
}

// `cart` selalu dipakai, juga saat ditolak: isinya sama, stoknya mungkin lebih baru
export interface CartResult {
  cart: CartLine[]
  error?: 'STOCK' | 'LIMIT'
}

export const lineKey = (line: { productId: string; packageId: string | null }): string =>
  `${line.productId}|${line.packageId ?? ''}`

export const lineLabel = (line: CartLine): string =>
  line.packageName === null
    ? line.name
    : `${line.name} · ${packageLabel(line.packageName, line.qtyPerPackage)}`

// Pilihan jual sebuah produk: satuan dasar, lalu tiap kemasan yang bisa dijual.
// Kalau barcode sebuah kemasan yang dipindai, hanya kemasan itu, selama bisa dijual.
export function saleOptions(product: SaleProduct, scannedPackageId?: string): CartLine[] {
  const base: CartLine = {
    productId: product.id,
    packageId: null,
    name: product.name,
    packageName: null,
    qtyPerPackage: 1,
    unitSymbol: product.unitSymbol,
    sellPrice: product.sellPrice,
    buyPrice: product.buyPrice,
    stock: product.stock,
    quantity: 1,
  }
  const packages = product.packages.flatMap((p) =>
    p.canSell && p.sellPrice !== null
      ? [{
          ...base,
          packageId: p.id,
          packageName: p.name,
          qtyPerPackage: p.qtyPerPackage,
          sellPrice: p.sellPrice,
        }]
      : []
  )
  const scanned = packages.filter((o) => o.packageId === scannedPackageId)
  return scanned.length > 0 ? scanned : [base, ...packages]
}

const exceedsStock = (cart: CartLine[], productId: string, stock: number): boolean =>
  cart
    .filter((l) => l.productId === productId)
    .reduce((sum, l) => sum + l.quantity * l.qtyPerPackage, 0) > stock

const withPrice = (line: CartLine, sellPrice: number): CartLine =>
  line.sellPrice === sellPrice ? line : { ...line, sellPrice, previousPrice: line.sellPrice }

export function addLine(cart: CartLine[], option: CartLine): CartResult {
  const key = lineKey(option)
  const exists = cart.some((l) => lineKey(l) === key)
  if (!exists && cart.length >= MAX_TRANSACTION_ITEMS) return { cart, error: 'LIMIT' }

  // Pilihan datang dari pencarian terbaru, jadi stoknya berlaku untuk semua baris produk ini
  const refreshed = cart.map((l) =>
    l.productId === option.productId ? { ...l, stock: option.stock } : l
  )
  const next = exists
    ? refreshed.map((l) =>
        lineKey(l) === key ? { ...withPrice(l, option.sellPrice), quantity: l.quantity + 1 } : l
      )
    : [...refreshed, { ...option, quantity: 1 }]
  return exceedsStock(next, option.productId, option.stock)
    ? { cart: refreshed, error: 'STOCK' }
    : { cart: next }
}

export function changeQuantity(cart: CartLine[], key: string, delta: number): CartResult {
  const line = cart.find((l) => lineKey(l) === key)
  if (!line) return { cart }
  const next = cart
    .map((l) => (l === line ? { ...l, quantity: l.quantity + delta } : l))
    .filter((l) => l.quantity > 0)
  return delta > 0 && exceedsStock(next, line.productId, line.stock)
    ? { cart, error: 'STOCK' }
    : { cart: next }
}

export const removeLine = (cart: CartLine[], key: string): CartLine[] =>
  cart.filter((l) => lineKey(l) !== key)

const lineTotalSen = (line: CartLine): number => toSen(line.sellPrice) * line.quantity

export const lineTotal = (line: CartLine): number => lineTotalSen(line) / 100

export const cartTotal = (cart: CartLine[]): number =>
  cart.reduce((sum, l) => sum + lineTotalSen(l), 0) / 100

export const isLineBelowCost = (line: CartLine): boolean =>
  isBelowCost(line.sellPrice, line.buyPrice, line.qtyPerPackage)

// Isi `changes` pada 409 PRICE_CHANGED
export interface PriceChange {
  productId: string
  packageId: string | null
  newPrice: number
}

export function applyPriceChanges(cart: CartLine[], changes: PriceChange[]): CartLine[] {
  const newPrices = new Map(changes.map((c) => [lineKey(c), c.newPrice]))
  return cart.map((l) => {
    const newPrice = newPrices.get(lineKey(l))
    return newPrice === undefined ? l : withPrice(l, newPrice)
  })
}

// Modal per produk, diambil ulang dari API untuk keranjang yang dipulihkan
export const applyCosts = (cart: CartLine[], costs: Map<string, number | null>): CartLine[] =>
  cart.map((l) => {
    const buyPrice = costs.get(l.productId)
    return buyPrice === undefined ? l : { ...l, buyPrice }
  })

export const toSaleItems = (cart: CartLine[]) =>
  cart.map((l) => ({
    productId: l.productId,
    packageId: l.packageId,
    quantity: l.quantity,
    sellPrice: l.sellPrice,
  }))

// Diurutkan supaya keranjang dengan isi yang sama selalu memakai kunci idempotensi yang sama
export const cartFingerprint = (cart: CartLine[]): string =>
  JSON.stringify(
    cart.map((l) => [lineKey(l), l.quantity, l.sellPrice] as const).sort(([a], [b]) => (a < b ? -1 : 1))
  )
