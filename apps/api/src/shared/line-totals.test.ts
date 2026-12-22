import { strict as assert } from 'node:assert'
import { lineProfit, lineRevenue } from './line-totals'

// Rumus sebelum ADR 0009, hanya benar kalau sellPrice adalah harga per satuan dasar
const oldRevenue = (sell: number, qty: number) => sell * qty
const oldProfit = (sell: number, buy: number, qty: number) => (sell - buy) * qty
const sen = (n: number) => Math.round(n * 100)

// Baris tanpa kemasan: rumus baru = rumus lama, termasuk harga desimal dan jual rugi
{
  const prices = [
    [2500, 1800],
    [3499.99, 2750.55],
    [1000.1, 333.33],
    [0.3, 0.1],
    [1500, 2000],
    [9_999_999.99, 0.01],
  ]
  for (const [sellPrice, buyPrice] of prices) {
    for (const quantity of [1, 3, 7, 24, 999]) {
      const line = { subtotal: sen(sellPrice * quantity) / 100, buyPrice, quantity }
      assert.equal(sen(lineRevenue(line)), sen(oldRevenue(sellPrice, quantity)))
      assert.equal(sen(lineProfit(line)), sen(oldProfit(sellPrice, buyPrice, quantity)))
    }
  }
}

// Baris kemasan: 2 box @ 11.000, isi 5, modal 1.800 per pcs. quantity = 10 satuan dasar
{
  const line = { subtotal: 22_000, buyPrice: 1_800, quantity: 10 }
  assert.equal(lineRevenue(line), 22_000)
  assert.equal(lineProfit(line), 4_000)
  assert.notEqual(oldProfit(11_000, 1_800, 10), 4_000)
}

// Hasil tidak membawa sisa pembulatan float (0.3 - 0.1 * 1 = 0.19999999999999998)
assert.equal(lineProfit({ subtotal: 0.3, buyPrice: 0.1, quantity: 1 }), 0.2)

// Prisma mengembalikan Decimal, bukan number. Number() dipanggil di dalam fungsi
{
  const decimal = (s: string) => ({ valueOf: () => s, toString: () => s })
  const line = { subtotal: decimal('22000.00'), buyPrice: decimal('1800.00'), quantity: 10 }
  assert.equal(lineRevenue(line), 22_000)
  assert.equal(lineProfit(line), 4_000)
}

console.log('line-totals: semua tes lulus')
