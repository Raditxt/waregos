import { strict as assert } from 'node:assert'
import { cartFingerprint, type CartLine } from './cart'
import { clearSessionOnLogout, loadPosSession, savePosSession, type PosSession } from './pos-session'

const store = new Map<string, string>()
Object.defineProperty(globalThis, 'sessionStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
})

const line: CartLine = {
  productId: 'gula', packageId: null, name: 'Gula 1 kg', packageName: null, qtyPerPackage: 1,
  unitSymbol: 'pcs', sellPrice: 17_500, buyPrice: 15_123, stock: 9, quantity: 2,
}
const session: PosSession = {
  cart: [line], paymentMethod: 'DEBT', paidAmount: '', customerName: 'Bu Sari',
  attempt: { key: 'kunci-1', fingerprint: 'f' }, uncertain: false,
}

// Modal tidak pernah ikut tersimpan; sisanya kembali utuh.
savePosSession('admin', session)
const raw = [...store.values()].join()
assert.equal(raw.includes('buyPrice'), false)
assert.equal(raw.includes('15123'), false)
assert.deepEqual(loadPosSession('admin'), { ...session, cart: [{ ...line, buyPrice: null }] })

// Isi keranjang yang dipulihkan tetap cocok dengan kunci idempotensi yang tersimpan.
assert.equal(cartFingerprint(loadPosSession('admin')!.cart), cartFingerprint([line]))

// Keranjang milik satu pengguna tidak terlihat pengguna lain.
assert.equal(loadPosSession('ibu'), null)

// Logout menghapus keranjang biasa, tapi tidak yang belum pasti tersimpan.
clearSessionOnLogout('admin')
assert.equal(loadPosSession('admin'), null)
savePosSession('admin', { ...session, uncertain: true })
clearSessionOnLogout('admin')
assert.equal(loadPosSession('admin')?.uncertain, true)

// Keranjang kosong tidak meninggalkan apa pun, termasuk kuncinya.
savePosSession('admin', { ...session, cart: [] })
assert.equal(store.size, 0)

// Isi rusak dianggap tidak ada; penyimpanan yang ditolak browser tidak mematikan POS.
savePosSession('admin', session)
for (const key of store.keys()) store.set(key, '{rusak')
assert.equal(loadPosSession('admin'), null)
for (const key of store.keys()) store.set(key, '{"cart":1}')
assert.equal(loadPosSession('admin'), null)
Object.defineProperty(globalThis, 'sessionStorage', {
  get() { throw new Error('diblokir') },
})
savePosSession('admin', session)
assert.equal(loadPosSession('admin'), null)
clearSessionOnLogout('admin')

console.log('pos-session: semua tes lulus')
