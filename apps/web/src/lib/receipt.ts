import { formatRupiah } from './format'

// Barang di balasan POST /transactions: snapshot saat dijual, bukan kemasan saat ini
// (ADR 0009, keputusan 4). Kolom kemasan null untuk baris satuan dasar.
export interface ReceiptItem {
  id: string
  productName: string
  // Selalu satuan dasar, juga untuk baris kemasan
  quantity: number
  packageName: string | null
  qtyPerPackage: number | null
  packageQuantity: number | null
  // Harga per satuan yang dijual (per kemasan untuk baris kemasan)
  sellPrice: number
  subtotal: number
}

export function receiptLine(item: ReceiptItem): { label: string; amount: string } {
  if (item.packageName !== null) {
    return {
      label: `${item.productName} · ${item.packageQuantity} ${item.packageName} (isi ${item.qtyPerPackage}) @ ${formatRupiah(item.sellPrice)}`,
      amount: `= ${formatRupiah(item.subtotal)}`,
    }
  }
  return {
    label: `${item.productName} ×${item.quantity}`,
    amount: formatRupiah(item.subtotal),
  }
}
