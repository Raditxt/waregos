import { MAX_PURCHASE_ITEMS, movingAverageCost } from '@waregos/utils'
import { formatRupiah } from './format'
import { packageLabel, toSen, type ProductPackage } from './packages'

// Baris form pembelian dan Saldo Awal (ADR 0009, keputusan 8). Jumlah dan harga diketik per
// satuan yang dipilih (sesuai nota); stok dan modal selalu dalam satuan dasar.

export interface PurchaseProduct {
  id: string
  name: string
  unitSymbol: string
  buyPrice: number | null
  sellPrice: number
  stock: number
  packages: ProductPackage[]
}

export interface PurchaseUnit {
  // null = satuan dasar
  packageId: string | null
  label: string
  qtyPerPackage: number
}

// Satu baris batch. Produk yang sama boleh muncul beberapa kali (beda kedaluwarsa atau satuan).
export interface DraftLine {
  key: string
  productId: string
  productName: string
  unitSymbol: string
  units: PurchaseUnit[]
  unit: PurchaseUnit
  // Jumlah satuan yang dibeli (jumlah Dus untuk baris Dus), bukan satuan dasar
  quantity: number
  // Harga per satuan yang dibeli
  buyPrice: number
  expiry: string // 'YYYY-MM' atau ''
  stock: number // stok produk saat ditambahkan (untuk pratinjau)
  // Modal per satuan dasar
  currentCost: number | null
  sellPrice: number
}

export function newLine(product: PurchaseProduct, key: string): DraftLine {
  const base: PurchaseUnit = { packageId: null, label: product.unitSymbol, qtyPerPackage: 1 }
  const packages = product.packages
    .filter((p) => p.canBuy)
    .map((p) => ({
      packageId: p.id,
      label: packageLabel(p.name, p.qtyPerPackage),
      qtyPerPackage: p.qtyPerPackage,
    }))
  return {
    key,
    productId: product.id,
    productName: product.name,
    unitSymbol: product.unitSymbol,
    units: [base, ...packages],
    unit: base,
    quantity: 1,
    buyPrice: product.buyPrice !== null ? Math.round(product.buyPrice) : 0,
    expiry: '',
    stock: product.stock,
    currentCost: product.buyPrice,
    sellPrice: product.sellPrice,
  }
}

// Harga dikosongkan supaya harga pcs tidak tersimpan sebagai harga dus, atau sebaliknya
export function changeUnit(line: DraftLine, packageId: string | null): DraftLine {
  const unit = line.units.find((u) => u.packageId === packageId)
  if (!unit || unit.packageId === line.unit.packageId) return line
  return { ...line, unit, buyPrice: 0 }
}

export interface AddResult {
  lines: DraftLine[]
  error?: 'LIMIT'
}

// Memilih produk dari pencarian menambah satu satuan dasar. Baris kemasan tidak pernah disentuh,
// supaya 2 Dus tidak diam-diam menjadi 3 Dus.
export function addProduct(lines: DraftLine[], product: PurchaseProduct, key: string): AddResult {
  const last = lines.findLastIndex((l) => l.productId === product.id && l.unit.packageId === null)
  if (last >= 0) {
    return { lines: lines.map((l, i) => (i === last ? { ...l, quantity: l.quantity + 1 } : l)) }
  }
  if (lines.length >= MAX_PURCHASE_ITEMS) return { lines, error: 'LIMIT' }
  return { lines: [...lines, newLine(product, key)] }
}

export const baseQuantity = (line: DraftLine): number => line.quantity * line.unit.qtyPerPackage

const lineSubtotalSen = (line: DraftLine): number => toSen(line.buyPrice) * line.quantity

export const lineSubtotal = (line: DraftLine): number => lineSubtotalSen(line) / 100

export const purchaseTotal = (lines: DraftLine[]): number =>
  lines.reduce((sum, l) => sum + lineSubtotalSen(l), 0) / 100

export interface CostPreview {
  stockAfter: number
  costBefore: number | null
  costAfter: number | null
}

// Dihitung berurutan per produk, seperti server; baris yang belum lengkap dilewati.
export function previewCosts(lines: DraftLine[]): Map<string, CostPreview> {
  const previews = new Map<string, CostPreview>()
  for (const l of lines) {
    const before = previews.get(l.productId) ?? {
      stockAfter: l.stock,
      costBefore: l.currentCost,
      costAfter: l.currentCost,
    }
    const quantity = baseQuantity(l)
    previews.set(
      l.productId,
      quantity > 0 && l.buyPrice > 0
        ? {
            ...before,
            stockAfter: before.stockAfter + quantity,
            costAfter: movingAverageCost({
              stock: before.stockAfter,
              cost: before.costAfter,
              quantity,
              subtotal: lineSubtotal(l),
            }),
          }
        : before
    )
  }
  return previews
}

const PRICE_JUMP_LIMIT = 0.3

// Kemungkinan salah ketik: harga per satuan dasar berbeda jauh dari modal saat ini.
// Berlaku juga saat stok 0: modal awal produk tetap jadi pembanding, terutama untuk Saldo Awal.
export function isPriceJump(line: DraftLine): boolean {
  if (line.currentCost === null || line.currentCost <= 0 || line.buyPrice <= 0) return false
  const expected = line.currentCost * line.unit.qtyPerPackage
  return Math.abs(line.buyPrice - expected) / expected > PRICE_JUMP_LIMIT
}

// Baris kemasan tidak boleh membawa `quantity`: API menolaknya dan menghitung sendiri isinya
export const toPurchaseItems = (lines: DraftLine[]) =>
  lines.map((l) => ({
    productId: l.productId,
    ...(l.unit.packageId !== null
      ? { packageId: l.unit.packageId, packageQuantity: l.quantity }
      : { quantity: l.quantity }),
    buyPrice: l.buyPrice,
    ...(l.expiry ? { expiryDate: l.expiry } : {}),
  }))

// Snapshot kemasan di riwayat pembelian; semua null untuk baris satuan dasar
export interface PurchasedPackage {
  packageName: string | null
  qtyPerPackage: number | null
  packageQuantity: number | null
  // Harga per satuan yang dibeli (per kemasan untuk baris kemasan)
  buyPrice: number
}

// "2 Dus isi 24 @ Rp50.000", atau null untuk baris satuan dasar
export const packagePurchaseLabel = (item: PurchasedPackage): string | null =>
  item.packageName !== null && item.qtyPerPackage !== null
    ? `${item.packageQuantity} ${packageLabel(item.packageName, item.qtyPerPackage)} @ ${formatRupiah(item.buyPrice)}`
    : null
