import { strict as assert } from 'node:assert'
import { AxiosError, CanceledError, type AxiosAdapter, type AxiosResponse } from 'axios'
import { api, getErrorMessage, isServerUnreachable, SERVER_UNREACHABLE_MESSAGE } from './api'

const withStatus = (status: number, data: unknown = undefined) =>
  new AxiosError('gagal', undefined, undefined, undefined, { status, data } as AxiosResponse)

// Tanpa balasan sama sekali: jaringan putus, server mati, atau timeout.
for (const code of [AxiosError.ERR_NETWORK, AxiosError.ECONNABORTED, AxiosError.ETIMEDOUT]) {
  const err = new AxiosError('tanpa balasan', code)
  assert.equal(isServerUnreachable(err), true, code)
  assert.equal(getErrorMessage(err), SERVER_UNREACHABLE_MESSAGE, code)
}

// Error dari gateway. Isi balasannya (halaman HTML atau JSON) tidak boleh tampil ke kasir.
for (const status of [502, 503, 504]) {
  for (const data of [undefined, '<html>Bad gateway</html>', { message: 'upstream error' }]) {
    const err = withStatus(status, data)
    assert.equal(isServerUnreachable(err), true, String(status))
    assert.equal(getErrorMessage(err), SERVER_UNREACHABLE_MESSAGE, String(status))
  }
}

// Server menjawab: bukan "tidak bisa dihubungi", pesannya tetap seperti semula.
for (const status of [400, 401, 403, 404, 409, 429, 500]) {
  const err = withStatus(status, { message: 'Pesan server' })
  assert.equal(isServerUnreachable(err), false, String(status))
  assert.equal(getErrorMessage(err), 'Pesan server', String(status))
}
assert.equal(
  getErrorMessage(withStatus(500)),
  'Terjadi gangguan pada server. Coba lagi dalam beberapa detik.'
)

// Dibatalkan oleh web sendiri, atau bukan error axios.
assert.equal(isServerUnreachable(new CanceledError()), false)
assert.equal(isServerUnreachable(new Error('lain')), false)
assert.equal(getErrorMessage(new Error('lain')), 'lain')

// Hanya GET yang diberi timeout bawaan. Pembelian dan hutang belum punya kunci idempotensi,
// jadi timeout di sana bisa memancing input ganda.
const timeoutOf = async (method: string, timeout?: number): Promise<number | undefined> => {
  let seen: number | undefined
  const adapter: AxiosAdapter = async (config) => {
    seen = config.timeout
    return { data: null, status: 200, statusText: 'OK', headers: {}, config }
  }
  await api.request({ url: '/x', method, timeout, adapter })
  return seen
}

const main = async () => {
  assert.equal(await timeoutOf('get'), 10_000)
  assert.equal(await timeoutOf('get', 3_000), 3_000)
  assert.equal(await timeoutOf('post'), 0)
  assert.equal(await timeoutOf('patch'), 0)
  assert.equal(await timeoutOf('post', 30_000), 30_000)
  console.log('api: semua tes lulus')
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
