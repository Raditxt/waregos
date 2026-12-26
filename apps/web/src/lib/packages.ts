import { parseNumber } from './format'

// Kemasan (Box, Dus) milik satu produk, seperti dikirim API. Isi selalu dalam satuan dasar (ADR 0009).
export interface ProductPackage {
  id: string
  name: string
  qtyPerPackage: number
  canBuy: boolean
  canSell: boolean
  sellPrice: number | null
  barcode: string | null
}

export type PackageInput = Omit<ProductPackage, 'id'>

// Nilai isian apa adanya; harga memakai titik ribuan
export interface PackageForm {
  name: string
  qtyPerPackage: string
  canBuy: boolean
  canSell: boolean
  sellPrice: string
  barcode: string
}

export const toSen = (rupiah: number): number => Math.round(rupiah * 100)

export const packageLabel = (name: string, qtyPerPackage: number): string =>
  `${name} isi ${qtyPerPackage}`

// `cost` adalah modal per satuan dasar; null kalau belum ada atau disembunyikan dari kasir.
// Harga yang sama dengan modal ikut dihitung, karena tidak ada untungnya.
export const isBelowCost = (
  sellPrice: number,
  cost: number | null,
  qtyPerPackage: number
): boolean => cost !== null && toSen(sellPrice) <= toSen(cost) * qtyPerPackage

// Barcode kosong dan harga kemasan yang tidak dijual dikirim null: undefined hilang dari JSON,
// dan API akan membiarkan nilai lamanya.
export function parsePackageForm(form: PackageForm): { input: PackageInput } | { error: string } {
  const name = form.name.trim()
  const qtyPerPackage = Number(form.qtyPerPackage)
  const sellPrice = Number(parseNumber(form.sellPrice))

  if (!name) return { error: 'Nama kemasan wajib diisi' }
  if (!Number.isInteger(qtyPerPackage) || qtyPerPackage < 2) {
    return { error: 'Isi kemasan harus bilangan bulat, minimal 2' }
  }
  if (!form.canBuy && !form.canSell) return { error: 'Kemasan harus bisa dibeli atau dijual' }
  if (form.canSell && !(sellPrice > 0)) {
    return { error: 'Harga jual wajib diisi untuk kemasan yang dijual' }
  }

  return {
    input: {
      name,
      qtyPerPackage,
      canBuy: form.canBuy,
      canSell: form.canSell,
      sellPrice: form.canSell ? sellPrice : null,
      barcode: form.barcode.trim() || null,
    },
  }
}
