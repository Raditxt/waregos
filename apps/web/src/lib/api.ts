import axios, { AxiosError } from 'axios'
import { toast } from 'sonner'
import { API_URL } from './config'

export const api = axios.create({
  baseURL: API_URL,
})

export const READ_TIMEOUT_MS = 10_000

// Interceptor: tambahkan token ke setiap request
api.interceptors.request.use((config) => {
  // Hanya GET. Request tulis yang belum punya kunci idempotensi (pembelian, hutang) bisa
  // tercatat dua kali kalau diulang setelah timeout.
  if (config.method === 'get' && !config.timeout) config.timeout = READ_TIMEOUT_MS
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('waregos_token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
  }
  return config
})

// Peta error code → pesan Bahasa Indonesia
const ERROR_MESSAGES: Record<string, string> = {
  UNAUTHORIZED: 'Sesi kamu sudah habis. Silakan login kembali.',
  FORBIDDEN: 'Kamu tidak memiliki akses ke fitur ini.',
  NOT_FOUND: 'Data tidak ditemukan.',
  VALIDATION_ERROR: 'Data yang dimasukkan tidak valid.',
  INVALID_CREDENTIALS: 'Username atau password salah.',
  TOO_MANY_REQUESTS: 'Terlalu banyak percobaan. Coba lagi dalam 1 menit.',
  TRANSACTION_FAILED: 'Transaksi gagal diproses.',
  CANCEL_FAILED: 'Gagal membatalkan transaksi.',
  CHANGE_PASSWORD_FAILED: 'Gagal mengubah password.',
  RESET_FAILED: 'Gagal mereset password.',
  PURCHASE_FAILED: 'Gagal mencatat pembelian.',
  CONFLICT: 'Data sudah ada, gunakan nama/username yang berbeda.',
}

export const SERVER_UNREACHABLE_MESSAGE = 'Server tidak bisa dihubungi. Cek internet, lalu coba lagi.'

/**
 * Tidak ada jawaban dari API: jaringan putus, timeout, atau error gateway (502/503/504).
 * Untuk request tulis ini berarti "belum tahu", bukan "gagal": server mungkin sudah menyimpan.
 */
export function isServerUnreachable(error: unknown): boolean {
  if (!(error instanceof AxiosError) || error.code === AxiosError.ERR_CANCELED) return false
  const status = error.response?.status
  return status === undefined || status === 502 || status === 503 || status === 504
}

/**
 * Menerjemahkan error dari API atau error umum menjadi pesan dalam Bahasa Indonesia
 */
export function getErrorMessage(error: unknown): string {
  if (isServerUnreachable(error)) return SERVER_UNREACHABLE_MESSAGE

  if (error instanceof AxiosError) {
    const data = error.response?.data
    const status = error.response?.status

    // Prioritaskan pesan spesifik dari backend (Zod messages, business logic errors)
    if (data?.message) {
      return data.message
    }

    // Fallback ke peta kode kalau backend gak kasih message
    if (data?.error && ERROR_MESSAGES[data.error]) {
      return ERROR_MESSAGES[data.error]
    }

    // Fallback berdasarkan HTTP status
    switch (status) {
      case 400: return 'Data yang dikirim tidak valid.'
      case 401: return 'Sesi kamu sudah habis. Silakan login kembali.'
      case 403: return 'Kamu tidak memiliki akses ke fitur ini.'
      case 404: return 'Data tidak ditemukan.'
      case 409: return 'Data sudah ada.'
      case 429: return 'Terlalu banyak permintaan. Coba lagi sebentar.'
      case 500: return 'Terjadi gangguan pada server. Coba lagi dalam beberapa detik.'
      default: return 'Terjadi kesalahan. Silakan coba lagi.'
    }
  }

  if (error instanceof Error) {
    return error.message
  }

  return 'Terjadi kesalahan yang tidak diketahui.'
}

// Interceptor: tangani 401 secara global – redirect ke login dan tampilkan toast
api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401 && typeof window !== 'undefined') {
      const isLoginEndpoint = error.config?.url?.includes('/auth/login')
      if (!isLoginEndpoint) {
        localStorage.removeItem('waregos_token')
        localStorage.removeItem('waregos_user')
        toast.error('Sesi kamu sudah habis. Silakan login kembali.')
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)