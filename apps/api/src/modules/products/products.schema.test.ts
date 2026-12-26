import { strict as assert } from 'node:assert'
import { createProductSchema, updateProductSchema } from './products.schema'

const UNIT_ID = '3f2b8c1e-6d4a-4b7f-9e21-5a8c0d7e4f10'

// --- Edit produk: hanya field yang dikirim yang boleh sampai ke service ---
{
  assert.deepEqual(updateProductSchema.parse({}), {})
  assert.deepEqual(updateProductSchema.parse({ sellPrice: 6000 }), { sellPrice: 6000 })
  assert.deepEqual(updateProductSchema.parse({ minStock: 12 }), { minStock: 12 })

  // Stok dan harga beli tidak bisa diubah lewat edit produk
  assert.deepEqual(updateProductSchema.parse({ stock: 99, buyPrice: 1 }), {})
}

// --- Produk baru: field yang kosong mendapat nilai bawaan ---
{
  const product = createProductSchema.parse({ name: 'Gula 1 kg', unitId: UNIT_ID, buyPrice: 15000, sellPrice: 17500 })
  assert.equal(product.stock, 0)
  assert.equal(product.minStock, 5)
  assert.equal(product.expiryAlertDays, 7)
}

console.log('products-schema: semua tes lulus')
