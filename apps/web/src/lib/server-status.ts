import axios from 'axios'
import { create } from 'zustand'
import { API_ORIGIN } from './config'

const ONLINE_INTERVAL_MS = 30_000
const OFFLINE_INTERVAL_MS = 10_000
const HEALTH_TIMEOUT_MS = 5_000

// Di luar komponen: AppShell dipasang ulang tiap pindah menu, statusnya tidak boleh ikut hilang
export const useServerStatus = create<{ online: boolean }>(() => ({ online: true }))

/** `/health` membalas 503 kalau API hidup tapi database mati, jadi status HTTP ikut dihitung. */
export async function checkServer(): Promise<boolean> {
  try {
    await axios.get(`${API_ORIGIN}/health`, { timeout: HEALTH_TIMEOUT_MS })
    return true
  } catch {
    return false
  }
}

/** Mengecek server berkala selama tab terlihat. Mengembalikan fungsi untuk berhenti. */
export function watchServer(
  check: () => Promise<boolean>,
  onResult: (online: boolean) => void
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  // Hanya jawaban pengecekan terakhir yang dipakai
  let latest = 0

  const pause = () => {
    latest++
    clearTimeout(timer)
  }
  const run = async () => {
    pause()
    if (document.visibilityState === 'hidden') return
    const current = latest
    const online = await check()
    if (current !== latest) return
    onResult(online)
    timer = setTimeout(run, online ? ONLINE_INTERVAL_MS : OFFLINE_INTERVAL_MS)
  }

  document.addEventListener('visibilitychange', run)
  window.addEventListener('online', run)
  window.addEventListener('offline', run)
  run()

  return () => {
    pause()
    document.removeEventListener('visibilitychange', run)
    window.removeEventListener('online', run)
    window.removeEventListener('offline', run)
  }
}
