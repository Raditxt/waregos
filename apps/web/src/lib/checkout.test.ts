import { strict as assert } from 'node:assert'
import { AxiosError, type AxiosResponse } from 'axios'
import { submitSale } from './checkout'

const reply = (status: number) =>
  new AxiosError('gagal', undefined, undefined, undefined, { status, data: {} } as AxiosResponse)
const noReply = new AxiosError('putus', AxiosError.ERR_NETWORK)

// Server tiruan: menjawab berurutan, dan menghitung berapa kali dikirimi.
const server = (...answers: (AxiosError | 'NOTA')[]) => {
  const calls = { count: 0 }
  const send = async () => {
    const answer = answers[calls.count++]
    assert.ok(answer, 'kiriman melebihi yang diharapkan')
    if (answer instanceof AxiosError) throw answer
    return answer
  }
  return { send, calls }
}

const run = async (uncertain: boolean, ...answers: (AxiosError | 'NOTA')[]) => {
  const { send, calls } = server(...answers)
  const outcome = await submitSale(send, uncertain)
  return [outcome.kind, calls.count] as const
}

const main = async () => {
  // Bayar pertama: hanya penolakan isi transaksi yang dikonfirmasi dengan kiriman kedua.
  assert.deepEqual(await run(false, 'NOTA'), ['SAVED', 1])
  for (const err of [noReply, reply(502), reply(503), reply(504)]) {
    assert.deepEqual(await run(false, err), ['UNCERTAIN', 1])
  }
  for (const status of [401, 403, 408, 429, 500]) {
    assert.deepEqual(await run(false, reply(status)), ['REJECTED', 1], String(status))
  }

  // Bukan penolakan isi transaksi: tidak menjawab apakah penjualannya sudah tersimpan.
  const undecided = [noReply, ...[401, 403, 408, 429, 500, 502, 503, 504].map(reply)]

  // Penolakan pertama belum dipercaya, baik di bayar pertama maupun saat Coba lagi. Server bisa
  // membaca stok setelah kiriman lain berkunci sama tersimpan (browser juga mengirim ulang
  // sendiri), lalu membalas "stok tidak cukup" untuk penjualan yang sudah masuk.
  for (const uncertain of [false, true]) {
    for (const status of [400, 404, 409, 422]) {
      const label = `${uncertain} ${status}`
      assert.deepEqual(await run(uncertain, reply(status), 'NOTA'), ['SAVED', 2], label)
      assert.deepEqual(await run(uncertain, reply(status), reply(status)), ['REJECTED', 2], label)
      for (const err of undecided) {
        assert.deepEqual(await run(uncertain, reply(status), err), ['UNCERTAIN', 2], label)
      }
    }
  }

  // Coba lagi yang tidak terjawab: tetap belum pasti, tanpa kiriman tambahan.
  assert.deepEqual(await run(true, 'NOTA'), ['SAVED', 1])
  for (const err of undecided) {
    assert.deepEqual(await run(true, err), ['UNCERTAIN', 1], String(err.response?.status))
  }

  // Yang dilaporkan adalah jawaban terakhir.
  const { send } = server(reply(400), reply(409))
  const outcome = await submitSale(send, true)
  assert.equal(outcome.kind === 'REJECTED' && (outcome.error as AxiosError).response?.status, 409)

  console.log('checkout: semua tes lulus')
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
