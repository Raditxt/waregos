import { strict as assert } from 'node:assert'
import { MAX_PURCHASE_ITEMS } from '@waregos/utils'
import {
  addProduct, baseQuantity, changeUnit, isPriceJump, lineSubtotal, newLine, packagePurchaseLabel, previewCosts,
  purchaseTotal, toPurchaseItems,
} from './purchase-lines'
import type { DraftLine, PurchaseProduct } from './purchase-lines'

const dus = {
  id: 'dus24', name: 'Dus', qtyPerPackage: 24, canBuy: true, canSell: false, sellPrice: null, barcode: null,
}
const box = { ...dus, id: 'box6', name: 'Box', qtyPerPackage: 6, canBuy: false, canSell: true, sellPrice: 15_000 }
const mie: PurchaseProduct = {
  id: 'mie', name: 'Mie X', unitSymbol: 'pcs', buyPrice: 2_000, sellPrice: 3_000, stock: 10,
  packages: [box, dus],
}
const baru: PurchaseProduct = { ...mie, id: 'baru', name: 'Produk Baru', buyPrice: null, stock: 0 }

let seq = 0
const pcsLine = (product: PurchaseProduct, quantity: number, buyPrice: number): DraftLine =>
  ({ ...newLine(product, `k${++seq}`), quantity, buyPrice })
const dusLine = (product: PurchaseProduct, quantity: number, buyPrice: number): DraftLine =>
  ({ ...changeUnit(newLine(product, `k${++seq}`), 'dus24'), quantity, buyPrice })

// Pilihan satuan: satuan dasar dulu, lalu kemasan yang bisa dibeli. Box (hanya dijual) tidak muncul.
assert.deepEqual(newLine(mie, 'a').units, [
  { packageId: null, label: 'pcs', qtyPerPackage: 1 },
  { packageId: 'dus24', label: 'Dus isi 24', qtyPerPackage: 24 },
])

// Produk tanpa kemasan yang bisa dibeli: hanya satuan dasar, harga terisi modal sekarang.
const plain = newLine({ ...mie, buyPrice: 1_999.6, packages: [box] }, 'a')
assert.equal(plain.units.length, 1)
assert.deepEqual([plain.unit.packageId, plain.quantity, plain.buyPrice], [null, 1, 2_000])
assert.equal(newLine(baru, 'a').buyPrice, 0)

// Ganti satuan mengosongkan harga, ke dua arah; jumlah dan kedaluwarsa tetap.
const typed = { ...pcsLine(mie, 2, 2_100), expiry: '2027-06' }
const toDus = changeUnit(typed, 'dus24')
assert.deepEqual([toDus.unit.label, toDus.buyPrice, toDus.quantity, toDus.expiry], ['Dus isi 24', 0, 2, '2027-06'])
const backToPcs = changeUnit({ ...toDus, buyPrice: 50_000 }, null)
assert.deepEqual([backToPcs.unit.label, backToPcs.buyPrice], ['pcs', 0])
// Satuan yang sama, atau yang tidak bisa dibeli, tidak mengubah apa pun.
assert.equal(changeUnit(typed, null), typed)
assert.equal(changeUnit(typed, 'box6'), typed)

// Stok 0, 2 dus isi 24 @ 50.000: 48 pcs, total 100.000, modal 2.083,33.
const twoDus = dusLine(baru, 2, 50_000)
assert.equal(baseQuantity(twoDus), 48)
assert.equal(lineSubtotal(twoDus), 100_000)
assert.equal(purchaseTotal([twoDus]), 100_000)
assert.deepEqual(previewCosts([twoDus]).get('baru'), { stockAfter: 48, costBefore: null, costAfter: 2_083.33 })

// Stok lama 10 @ 2.000: (20.000 + 100.000) / 58 = 2.068,9655...
assert.deepEqual(previewCosts([dusLine(mie, 2, 50_000)]).get('mie'), {
  stockAfter: 58, costBefore: 2_000, costAfter: 2_068.97,
})

// Stok minus: modal lama tidak dipakai, stok tetap dijumlahkan.
assert.deepEqual(previewCosts([dusLine({ ...mie, stock: -3 }, 2, 50_000)]).get('mie'), {
  stockAfter: 45, costBefore: 2_000, costAfter: 2_083.33,
})

// Campuran dus + pcs, berurutan dan dibulatkan per baris seperti server:
// 2.068,97, lalu (58 × 2.068,97 + 5 × 2.500) / 63 = 2.103,1787...
const mixed = [dusLine(mie, 2, 50_000), pcsLine(mie, 5, 2_500)]
assert.deepEqual(previewCosts(mixed).get('mie'), { stockAfter: 63, costBefore: 2_000, costAfter: 2_103.18 })
assert.equal(purchaseTotal(mixed), 112_500)

// Urutan baris berpengaruh karena modal dibulatkan per baris, sama seperti server:
// dus dulu 8,33 lalu (12 × 8,33 + 3) / 15 = 6,864; pcs dulu 1 lalu (3 + 100) / 15 = 6,8666...
const lusin: PurchaseProduct = { ...baru, id: 'lusin', packages: [{ ...dus, qtyPerPackage: 12 }] }
const order = [dusLine(lusin, 1, 100), pcsLine(lusin, 3, 1)]
assert.equal(previewCosts(order).get('lusin')?.costAfter, 6.86)
assert.equal(previewCosts([...order].reverse()).get('lusin')?.costAfter, 6.87)

// Produk lain di antaranya tidak saling memengaruhi; baris yang belum lengkap dilewati.
const several = previewCosts([mixed[0], twoDus, mixed[1], dusLine(mie, 3, 0), pcsLine(mie, 0, 2_000)])
assert.equal(several.get('mie')?.costAfter, 2_103.18)
assert.equal(several.get('baru')?.costAfter, 2_083.33)

// Total dihitung dalam sen.
assert.equal(purchaseTotal([pcsLine(mie, 1, 0.1), pcsLine(mie, 1, 0.2)]), 0.3)

// Beda harga > 30% dibandingkan per satuan dasar: modal 2.000 × 24 = 48.000 per dus.
assert.equal(isPriceJump(dusLine(mie, 2, 50_000)), false)
assert.equal(isPriceJump(dusLine(mie, 2, 62_400)), false, 'tepat 30% belum diperingatkan')
assert.equal(isPriceJump(dusLine(mie, 2, 62_401)), true)
assert.equal(isPriceJump(dusLine(mie, 2, 2_000)), true, 'harga pcs terketik sebagai harga dus')
assert.equal(isPriceJump(pcsLine(mie, 2, 50_000)), true, 'harga dus terketik sebagai harga pcs')
assert.equal(isPriceJump(pcsLine(mie, 2, 2_100)), false)
assert.equal(isPriceJump(dusLine(mie, 2, 0)), false, 'harga belum diisi')
assert.equal(isPriceJump(twoDus), false, 'belum ada modal pembanding')
// Stok 0 (Saldo Awal): modal awal produk tetap jadi pembanding.
const kosong: PurchaseProduct = { ...mie, stock: 0 }
assert.equal(isPriceJump(dusLine(kosong, 2, 2_000)), true, 'stok 0, harga pcs sebagai harga dus')
assert.equal(isPriceJump(dusLine(kosong, 2, 50_000)), false)
assert.equal(isPriceJump(pcsLine(kosong, 2, 50_000)), true, 'stok 0, harga dus sebagai harga pcs')
assert.equal(isPriceJump(dusLine({ ...kosong, buyPrice: null }, 2, 2_000)), false, 'modal kosong')
assert.equal(isPriceJump(dusLine({ ...kosong, buyPrice: 0 }, 2, 2_000)), false, 'modal 0')

/// Produk baru di form: satu baris satuan dasar.
const quantities = (lines: DraftLine[]) => lines.map((l) => [l.key, l.unit.packageId, l.quantity])
assert.deepEqual(quantities(addProduct([], mie, 'baru').lines), [['baru', null, 1]])

// Produk sudah ada: +1 di baris satuan dasar terakhir, walaupun baris terakhirnya Dus.
const pcsA = { ...pcsLine(mie, 5, 2_500), key: 'pcsA' }
const pcsB = { ...pcsLine(mie, 7, 2_600), key: 'pcsB' }
const dusA = { ...dusLine(mie, 2, 50_000), key: 'dusA' }
const other = { ...pcsLine(baru, 3, 1_000), key: 'lain' }
assert.deepEqual(quantities(addProduct([pcsA, pcsB, dusA, other], mie, 'baru').lines), [
  ['pcsA', null, 5], ['pcsB', null, 8], ['dusA', 'dus24', 2], ['lain', null, 3],
])

/// Semua barisnya kemasan: baris satuan dasar baru, jumlah Dus tidak berubah.
const dusB = { ...dusLine(mie, 3, 51_000), key: 'dusB' }
const loose = addProduct([dusA, dusB], mie, 'baru').lines
assert.deepEqual(quantities(loose), [['dusA', 'dus24', 2], ['dusB', 'dus24', 3], ['baru', null, 1]])
assert.deepEqual(loose.slice(0, 2), [dusA, dusB])
assert.equal(loose[2].buyPrice, 2_000)

/// Baris baru kena batas nota; menambah jumlah pada baris yang sudah ada tidak.
const fullOfDus = Array.from({ length: MAX_PURCHASE_ITEMS }, () => dusA)
assert.deepEqual(addProduct(fullOfDus, mie, 'baru'), { lines: fullOfDus, error: 'LIMIT' })
assert.deepEqual(addProduct(fullOfDus, baru, 'baru'), { lines: fullOfDus, error: 'LIMIT' })
assert.equal(addProduct(fullOfDus.slice(1), mie, 'baru').lines.length, MAX_PURCHASE_ITEMS)
const fullWithPcs = addProduct([...fullOfDus.slice(1), pcsA], mie, 'baru')
assert.equal(fullWithPcs.error, undefined)
assert.equal(fullWithPcs.lines.at(-1)?.quantity, 6)

// Isi request: baris kemasan tanpa quantity, baris satuan dasar tanpa kolom kemasan.
assert.deepEqual(toPurchaseItems([{ ...mixed[0], expiry: '2027-06' }, mixed[1]]), [
  { productId: 'mie', packageId: 'dus24', packageQuantity: 2, buyPrice: 50_000, expiryDate: '2027-06' },
  { productId: 'mie', quantity: 5, buyPrice: 2_500 },
])

// Riwayat memakai snapshot; baris satuan dasar tidak punya label kemasan.
const saved = { packageName: 'Dus', qtyPerPackage: 24, packageQuantity: 2, buyPrice: 50_000 }
assert.equal(packagePurchaseLabel(saved)?.replace(/\s/g, ' '), '2 Dus isi 24 @ Rp 50.000')
assert.equal(
  packagePurchaseLabel({ packageName: null, qtyPerPackage: null, packageQuantity: null, buyPrice: 2_000 }),
  null
)

console.log('purchase-lines: semua tes lulus')
