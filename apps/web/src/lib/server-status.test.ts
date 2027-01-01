import { strict as assert } from 'node:assert'
import { mock } from 'node:test'
import { watchServer } from './server-status'

mock.timers.enable({ apis: ['setTimeout'] })
const page = Object.assign(new EventTarget(), { visibilityState: 'visible' })
const browser = new EventTarget()
Object.assign(globalThis, { document: page, window: browser })

const show = (state: 'visible' | 'hidden') => {
  page.visibilityState = state
  page.dispatchEvent(new Event('visibilitychange'))
}
const settle = async () => { for (let i = 0; i < 5; i++) await Promise.resolve() }
const wait = async (ms: number) => { mock.timers.tick(ms); await settle() }

const main = async () => {
  let online = true
  let checks = 0
  const seen: boolean[] = []
  const stop = watchServer(async () => { checks++; return online }, (o) => seen.push(o))

  // Langsung dicek, lalu tiap 30 detik selama server hidup.
  await settle()
  assert.deepEqual(seen, [true])
  await wait(29_999)
  assert.equal(checks, 1)
  online = false
  await wait(1)
  assert.deepEqual(seen, [true, false])

  // Saat mati dicek lebih sering, jadi pulihnya ketahuan dalam 10 detik.
  online = true
  await wait(10_000)
  assert.deepEqual(seen, [true, false, true])

  // Tab tidak terlihat: berhenti. Begitu dibuka lagi: langsung dicek.
  show('hidden')
  await wait(600_000)
  assert.equal(checks, 3)
  show('visible')
  await settle()
  assert.equal(checks, 4)

  // Jaringan perangkat berubah: tidak menunggu giliran, kecuali tab tersembunyi.
  browser.dispatchEvent(new Event('online'))
  await settle()
  assert.equal(checks, 5)
  show('hidden')
  browser.dispatchEvent(new Event('offline'))
  await settle()
  assert.equal(checks, 5)

  stop()
  show('visible')
  await wait(600_000)
  assert.equal(checks, 5)

  // Jawaban pengecekan lama yang datang terlambat tidak menimpa yang baru, dan tidak
  // menjadwalkan pengecekan ganda.
  const answers: ((online: boolean) => void)[] = []
  const late: boolean[] = []
  const stopLate = watchServer(() => new Promise((r) => answers.push(r)), (o) => late.push(o))
  browser.dispatchEvent(new Event('online'))
  answers[1](true)
  await settle()
  answers[0](false)
  await settle()
  assert.deepEqual(late, [true])
  await wait(30_000)
  assert.equal(answers.length, 3)
  stopLate()
  answers[2](false)
  await settle()
  assert.deepEqual(late, [true])

  console.log('server-status: semua tes lulus')
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
