import { strict as assert } from 'node:assert'
import { receiptLine } from './receipt'
import type { ReceiptItem } from './receipt'

// Intl menulis "Rp" lalu spasi tak terputus (U+00A0)
const text = (item: ReceiptItem): string[] =>
  Object.values(receiptLine(item)).map((s) => s.replace(/\u00a0/g, ' '))

const pcs: ReceiptItem = {
  id: 'item-1', productName: 'Obat Nyamuk X', quantity: 1, packageName: null, qtyPerPackage: null,
  packageQuantity: null, sellPrice: 2_500, subtotal: 2_500,
}

// Baris satuan dasar
assert.deepEqual(text({ ...pcs, quantity: 3, subtotal: 7_500 }), ['Obat Nyamuk X ×3', 'Rp 7.500'])

// Baris kemasan: jumlah kemasan yang tampil (2 Box), bukan satuan dasar (10)
const box: ReceiptItem = {
  id: 'item-2', productName: 'Obat Nyamuk X', quantity: 10, packageName: 'Box', qtyPerPackage: 5,
  packageQuantity: 2, sellPrice: 11_000, subtotal: 22_000,
}
assert.deepEqual(text(box), ['Obat Nyamuk X · 2 Box (isi 5) @ Rp 11.000', '= Rp 22.000'])

// Kemasannya lalu diganti nama dan harga: struk tetap memakai nama dan harga saat dijual
const currentPackage = { id: 'box5', name: 'Pak', sellPrice: 12_500 }
const sold = { ...box, packageId: currentPackage.id }
const [label, amount] = text(sold)
assert.notEqual(sold.packageName, currentPackage.name)
assert.notEqual(sold.sellPrice, currentPackage.sellPrice)
assert.equal(`${label} ${amount}`, 'Obat Nyamuk X · 2 Box (isi 5) @ Rp 11.000 = Rp 22.000')

console.log('receipt: semua tes lulus')
