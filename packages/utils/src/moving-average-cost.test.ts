import { strict as assert } from 'node:assert'
import { movingAverageCost } from './index'

// 2 dus isi 24 @ 50.000 di atas 10 pcs bermodal 2.000: (20.000 + 100.000) / 58 = 2.068,9655...
assert.equal(movingAverageCost({ stock: 10, cost: 2000, quantity: 48, subtotal: 100_000 }), 2068.97)

// Stok habis, stok minus, atau modal belum ada: modal = subtotal / jumlah = 2.083,333...
assert.equal(movingAverageCost({ stock: 0, cost: 2000, quantity: 48, subtotal: 100_000 }), 2083.33)
assert.equal(movingAverageCost({ stock: -3, cost: 2000, quantity: 48, subtotal: 100_000 }), 2083.33)
assert.equal(movingAverageCost({ stock: 10, cost: null, quantity: 48, subtotal: 100_000 }), 2083.33)

// Dibulatkan sekali di akhir: harga per pcs 8,333... tidak dibulatkan dulu menjadi 8,33.
// (3 × 1 + 100) / 15 = 6,8666...; kalau dibulatkan dua kali hasilnya 6,86
assert.equal(movingAverageCost({ stock: 3, cost: 1, quantity: 12, subtotal: 100 }), 6.87)

// Tepat setengah sen dibulatkan ke atas, sama dengan ROUND(numeric) di Postgres: 2,01 / 2 = 1,005
assert.equal(movingAverageCost({ stock: 0, cost: null, quantity: 2, subtotal: 2.01 }), 1.01)

// Tanpa kemasan (contoh ADR 0001 dengan harga satuan): 10 @ 1.000 + 10 @ 1.200 = 1.100
assert.equal(movingAverageCost({ stock: 10, cost: 1000, quantity: 10, subtotal: 12_000 }), 1100)

console.log('moving-average-cost: semua tes lulus')
