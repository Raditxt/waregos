import { strict as assert } from 'node:assert'
import { MAX_TRANSACTION_ITEMS } from '@waregos/utils'
import {
  addLine, applyCosts, applyPriceChanges, cartFingerprint, cartTotal, changeQuantity, isLineBelowCost, lineKey,
  lineLabel, lineTotal, removeLine, saleOptions, toSaleItems,
} from './cart'
import type { CartLine, SaleProduct } from './cart'

const box = {
  id: 'box5', name: 'Box', qtyPerPackage: 5, canBuy: true, canSell: true, sellPrice: 11_000, barcode: null,
}
const dus = { ...box, id: 'dus40', name: 'Dus', qtyPerPackage: 40, canSell: false, sellPrice: null }
const obat: SaleProduct = {
  id: 'obat', name: 'Obat Nyamuk X', sellPrice: 2_500, buyPrice: 1_800, stock: 20, unitSymbol: 'pcs',
  packages: [box, dus],
}

const add = (cart: CartLine[], option: CartLine): CartLine[] => {
  const result = addLine(cart, option)
  assert.equal(result.error, undefined, 'baris seharusnya bisa ditambahkan')
  return result.cart
}
const quantities = (cart: CartLine[]) => cart.map((l) => [l.packageId, l.quantity])

// Satu pilihan per satuan yang bisa dijual; Dus (canSell = false) tidak muncul.
const [pcs, box5, ...rest] = saleOptions(obat)
assert.equal(rest.length, 0)
assert.equal(lineLabel(pcs), 'Obat Nyamuk X')
assert.equal(lineLabel(box5), 'Obat Nyamuk X · Box isi 5')
assert.deepEqual([pcs.sellPrice, box5.sellPrice], [2_500, 11_000])

// Barcode kemasan dipindai: hanya kemasan itu, supaya kasir tidak salah pilih pcs.
assert.deepEqual(saleOptions(obat, 'box5'), [box5])
// Dus tidak dijual: tampilkan satuan lain yang bisa dijual.
assert.deepEqual(saleOptions(obat, 'dus40'), [pcs, box5])

// "1 Box + 2 pcs" = dua baris yang tidak saling mengubah.
const mixed = add(add(add([], box5), pcs), pcs)
assert.deepEqual(quantities(mixed), [['box5', 1], [null, 2]])
assert.deepEqual(quantities(removeLine(mixed, lineKey(pcs))), [['box5', 1]])

// Batas stok = total satuan dasar per produk, lintas kemasan.
const stock7 = { ...obat, stock: 7 }
const [pcs7, box7] = saleOptions(stock7)
const full = add(add(add([], box7), pcs7), pcs7)
assert.deepEqual(addLine(full, pcs7), { cart: full, error: 'STOCK' })
assert.deepEqual(addLine(full, box7), { cart: full, error: 'STOCK' })
assert.deepEqual(changeQuantity(full, lineKey(pcs7), 1), { cart: full, error: 'STOCK' })
assert.deepEqual(changeQuantity(full, lineKey(box7), 1), { cart: full, error: 'STOCK' })
assert.deepEqual(addLine([], saleOptions({ ...obat, stock: 4 })[1]), { cart: [], error: 'STOCK' }, 'stok < isi')

// Mengurangi selalu boleh; sampai 0 barisnya hilang.
const less = changeQuantity(full, lineKey(box7), -1)
assert.equal(less.error, undefined)
assert.deepEqual(quantities(less.cart), [[null, 2]])

// Stok terbaru dari pencarian berlaku untuk semua baris produk itu.
const restocked = add(full, saleOptions({ ...obat, stock: 20 })[0])
assert.equal(changeQuantity(restocked, lineKey(box7), 1).error, undefined)

// Stok turun di perangkat lain: tambah ditolak, tetapi tombol + ikut memakai stok terbaru.
const twoPcs = add(add([], pcs), pcs)
const refused = addLine(twoPcs, { ...pcs, stock: 2 })
assert.equal(refused.error, 'STOCK')
assert.equal(changeQuantity(refused.cart, lineKey(pcs), 1).error, 'STOCK')

// Tambah lagi dengan harga baru dari pencarian: baris memakai harga yang dilihat kasir, dan ditandai.
const [newer] = add(twoPcs, { ...pcs, sellPrice: 2_750 })
assert.deepEqual([newer.quantity, newer.sellPrice, newer.previousPrice], [3, 2_750, 2_500])
assert.equal(add(twoPcs, pcs)[0].previousPrice, undefined, 'harga sama tidak ditandai')

// Batas jumlah baris menghitung baris, bukan produk. Baris yang sudah ada tetap bisa ditambah.
const many = Array.from({ length: MAX_TRANSACTION_ITEMS - 1 }, (_, i) => ({ ...pcs, productId: `p${i}` }))
const atLimit = add(many, pcs)
assert.deepEqual(addLine(atLimit, box5), { cart: atLimit, error: 'LIMIT' })
assert.equal(add(atLimit, pcs).length, MAX_TRANSACTION_ITEMS)

// Total: 1 Box Rp11.000 + 2 pcs Rp2.500 = Rp16.000, dihitung dalam sen.
assert.equal(cartTotal(mixed), 16_000)
assert.equal(cartTotal([]), 0)
assert.equal(lineTotal({ ...pcs, sellPrice: 1_000.1, quantity: 3 }), 3_000.3)
assert.equal(cartTotal([{ ...pcs, sellPrice: 0.1 }, { ...box5, sellPrice: 0.2 }]), 0.3)

// Margin baris kemasan dibandingkan dengan modal × isi (1.800 × 5 = 9.000).
assert.equal(isLineBelowCost(box5), false)
assert.equal(isLineBelowCost({ ...box5, sellPrice: 9_000 }), true)
assert.equal(isLineBelowCost({ ...pcs, sellPrice: 1_800 }), true)
assert.equal(isLineBelowCost({ ...box5, sellPrice: 1, buyPrice: null }), false, 'kasir tidak punya modal')

// 409 PRICE_CHANGED: hanya baris (produk, kemasan) yang disebut yang berubah dan ditandai.
const repriced = applyPriceChanges(mixed, [{ productId: 'obat', packageId: 'box5', newPrice: 11_500 }])
assert.deepEqual(repriced.map((l) => [l.sellPrice, l.previousPrice]), [[11_500, 11_000], [2_500, undefined]])
assert.deepEqual(quantities(repriced), quantities(mixed), 'keranjang tetap utuh')
const pcsRepriced = applyPriceChanges(mixed, [{ productId: 'obat', packageId: null, newPrice: 2_750 }])
assert.deepEqual(pcsRepriced.map((l) => l.sellPrice), [11_000, 2_750])

// Isi request: jumlah kemasan, bukan satuan dasar, dan harga yang tampil.
assert.deepEqual(toSaleItems(repriced), [
  { productId: 'obat', packageId: 'box5', quantity: 1, sellPrice: 11_500 },
  { productId: 'obat', packageId: null, quantity: 2, sellPrice: 2_500 },
])

// Fingerprint idempotensi: urutan baris tidak berpengaruh, isi keranjang berpengaruh.
assert.equal(cartFingerprint(mixed), cartFingerprint([...mixed].reverse()))
assert.notEqual(cartFingerprint(mixed), cartFingerprint(repriced))
assert.notEqual(cartFingerprint([pcs]), cartFingerprint([{ ...box5, sellPrice: pcs.sellPrice }]))
assert.notEqual(cartFingerprint(mixed), cartFingerprint(add(mixed, pcs)))

// Modal yang diambil ulang setelah muat ulang halaman: cek margin hidup lagi.
const restored = mixed.map((l) => ({ ...l, buyPrice: null }))
assert.equal(restored.some(isLineBelowCost), false)
assert.deepEqual(applyCosts(restored, new Map([['obat', 1_800]])), mixed)
assert.equal(applyCosts(restored, new Map([['obat', 2_500]])).some(isLineBelowCost), true)
assert.deepEqual(applyCosts(mixed, new Map([['lain', 1]])), mixed)

console.log('cart: semua tes lulus')
