import { strict as assert } from 'node:assert'
import { isBelowCost, packageLabel, parsePackageForm } from './packages'

// Peringatan margin: harga kemasan ≤ modal × isi (ADR 0009, keputusan 7).
assert.equal(isBelowCost(11_000, 1_800, 5), false)
assert.equal(isBelowCost(9_000, 1_800, 5), true, 'sama dengan modal ikut diperingatkan')
assert.equal(isBelowCost(8_500, 1_800, 5), true)
// Modal rata-rata bisa pecahan: 3 × 1.000,10 = 3.000,30, bukan 3.000,2999999999997
assert.equal(isBelowCost(3_000.3, 1_000.1, 3), true)
// Modal belum ada, atau disembunyikan dari kasir: tidak ada yang bisa dibandingkan.
assert.equal(isBelowCost(1, null, 5), false)

assert.equal(packageLabel('Box', 5), 'Box isi 5')

// Form kemasan: aturan yang sama dengan API, diperiksa sebelum request dikirim.
const box = {
  name: ' Box ', qtyPerPackage: '5', canBuy: true, canSell: true, sellPrice: '11.000', barcode: ' 899 ',
}
const errorOf = (patch: Partial<typeof box>) => {
  const result = parsePackageForm({ ...box, ...patch })
  return 'error' in result ? result.error : null
}

assert.deepEqual(parsePackageForm(box), {
  input: { name: 'Box', qtyPerPackage: 5, canBuy: true, canSell: true, sellPrice: 11_000, barcode: '899' },
})
// Null, bukan undefined: undefined hilang dari JSON dan API membiarkan nilai lama.
assert.deepEqual(parsePackageForm({ ...box, canSell: false, barcode: '  ' }), {
  input: { name: 'Box', qtyPerPackage: 5, canBuy: true, canSell: false, sellPrice: null, barcode: null },
})

assert.match(errorOf({ name: '  ' })!, /Nama kemasan wajib/)
for (const qtyPerPackage of ['', '0', '1', '-5', '2.5', 'lima']) {
  assert.match(errorOf({ qtyPerPackage })!, /Isi kemasan/, `isi "${qtyPerPackage}" harus ditolak`)
}
assert.equal(errorOf({ qtyPerPackage: '2' }), null)
assert.match(errorOf({ canBuy: false, canSell: false })!, /dibeli atau dijual/)
assert.match(errorOf({ sellPrice: '' })!, /Harga jual wajib/)
assert.match(errorOf({ sellPrice: '0' })!, /Harga jual wajib/)
assert.equal(errorOf({ canSell: false, sellPrice: '' }), null, 'kemasan khusus beli tidak butuh harga')

console.log('packages: semua tes lulus')
