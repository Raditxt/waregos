'use client'

import { useEffect, useReducer, useRef, useState, useCallback } from 'react'
import { AxiosError } from 'axios'
import { toast } from 'sonner'
import { isClosableDate, shopDateString } from '@waregos/utils'
import { api, getErrorMessage } from '@/lib/api'
import { formatRupiah, formatShopDate, formatShopTime } from '@/lib/format'
import {
  cashChangeSinceClosing,
  cashRows,
  closeBookBlocker,
  formatCashInput,
  hasDayChanged,
  readCashCount,
  MAX_CLOSING_NOTE,
  type ClosingCash,
} from '@/lib/closing-cash'
import { ClosingHistory, formatDifference } from './closing-history'
import { DayChangedModal } from './day-changed-modal'
import { format } from 'date-fns'
import { id } from 'date-fns/locale'
import {
  ShoppingCart, DollarSign, TrendingUp, Package,
  Banknote, CreditCard, Loader2,
  CheckCircle2, XCircle, Clock, Calendar, TriangleAlert
} from 'lucide-react'

interface ClosingData extends ClosingCash {
  date: string
  totalTransactions: number
  cancelledTransactions: number
  totalRevenue: number
  totalProfit: number
  totalItems: number
  byPaymentMethod: {
    CASH: { count: number; total: number }
    QRIS: { count: number; total: number }
    DEBT: { count: number; total: number }
    TRANSFER: { count: number; total: number }
  }
  lastTransaction: {
    invoiceNumber: string
    createdAt: string
    totalAmount: number
  } | null
}

export default function ClosingPage() {
  const now = new Date()
  const today = shopDateString(now)
  const [selectedDate, setSelectedDate] = useState(today)
  // Hari toko saat selectedDate terakhir dipilih, lihat hasDayChanged
  const [checkedOn, setCheckedOn] = useState(today)
  const [, recheckDay] = useReducer((n: number) => n + 1, 0)
  const [data, setData] = useState<ClosingData | null>(null)
  const [loading, setLoading] = useState(true)
  const [actualCash, setActualCash] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const lastRequest = useRef(0)

  // Isian tidak disentuh, supaya tetap ada setelah kas berubah atau koneksi putus.
  // Gagal memuat = data dikosongkan: angka lama tidak boleh dipakai untuk Tutup Buku.
  const loadClosing = useCallback(async (date: string) => {
    const request = ++lastRequest.current
    try {
      const res = await api.get('/reports/closing', { params: { date } })
      if (request === lastRequest.current) setData(res.data.data)
    } catch {
      if (request === lastRequest.current) setData(null)
    } finally {
      if (request === lastRequest.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const run = async () => {
      setLoading(true)
      await loadClosing(selectedDate)
    }
    run()
  }, [selectedDate, loadClosing])

  // Jam hanya dibaca saat render, jadi render ulang begitu tab aktif lagi
  useEffect(() => {
    document.addEventListener('visibilitychange', recheckDay)
    window.addEventListener('focus', recheckDay)
    return () => {
      document.removeEventListener('visibilitychange', recheckDay)
      window.removeEventListener('focus', recheckDay)
    }
  }, [])

  const dayChanged = !saving && hasDayChanged({ date: selectedDate, checkedOn }, now)

  const changeDate = (date: string) => {
    if (!date) return
    setActualCash('')
    setNotes('')
    setSelectedDate(date)
    setCheckedOn(today)
  }

  // Dua pilihan di DayChangedModal. Isian sengaja tidak dikosongkan.
  const moveToToday = () => {
    setSelectedDate(today)
    setCheckedOn(today)
  }
  const stayOnDate = () => {
    setCheckedOn(today)
    setLoading(true)
    loadClosing(selectedDate)
  }

  const count = data ? readCashCount(actualCash, data.expectedCash) : null
  const cashDiff = count?.difference ?? 0
  const closable = data !== null && isClosableDate(data.date, now)
  const blocker = data ? closeBookBlocker({ date: data.date, count, notes }, now) : null
  const latestClosing = data?.closings?.[0]
  const cashChange = data ? cashChangeSinceClosing(data) : 0

  const closeBook = async () => {
    if (!data || !count || blocker || saving) return
    // Halaman bisa dibiarkan terbuka lewat tengah malam tanpa render ulang
    if (hasDayChanged({ date: selectedDate, checkedOn }, new Date())) {
      recheckDay()
      return
    }
    setSaving(true)
    try {
      await api.post('/reports/closing', {
        date: data.date,
        expectedCash: data.expectedCash,
        actualCash: count.actualCash,
        notes: notes.trim() || undefined,
      })
      setActualCash('')
      setNotes('')
      toast.success('Hasil hitung kas tersimpan')
    } catch (err) {
      const status = err instanceof AxiosError ? err.response?.status : undefined
      // Tanpa balasan yang jelas, barisnya bisa saja sudah tersimpan
      toast.error(
        status && status < 500
          ? getErrorMessage(err)
          : 'Belum pasti tersimpan. Cek daftar Hasil Tutup Buku sebelum menekan lagi.'
      )
    }
    // Tombol tetap mati sampai daftar terbaru dari server tampil
    await loadClosing(data.date)
    setSaving(false)
  }

  const summaryCards = [
    {
      label: 'Total Transaksi',
      value: `${data?.totalTransactions ?? 0}`,
      sub: `${data?.cancelledTransactions ?? 0} dibatalkan`,
      icon: ShoppingCart,
      color: '#3b82f6',
      bg: 'rgba(59,130,246,0.1)',
    },
    {
      label: 'Total Omzet',
      value: formatRupiah(data?.totalRevenue ?? 0),
      sub: 'pendapatan kotor',
      icon: DollarSign,
      color: '#22c55e',
      bg: 'rgba(34,197,94,0.1)',
    },
    {
      label: 'Total Profit',
      value: formatRupiah(data?.totalProfit ?? 0),
      sub: 'keuntungan bersih',
      icon: TrendingUp,
      color: '#f97316',
      bg: 'rgba(249,115,22,0.1)',
    },
    {
      label: 'Item Terjual',
      value: `${data?.totalItems ?? 0}`,
      sub: 'dari semua transaksi',
      icon: Package,
      color: '#a855f7',
      bg: 'rgba(168,85,247,0.1)',
    },
  ]

  const paymentRows = [
    { key: 'CASH', label: 'Tunai', icon: Banknote, color: '#22c55e' },
    { key: 'DEBT', label: 'Hutang', icon: CreditCard, color: '#f59e0b' },
  ]

  return (
    <>
    <div inert={dayChanged} className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--foreground)' }}>
            Closing Harian
          </h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
            Rekap & tutup buku akhir hari
          </p>
        </div>
        <div
          className="flex items-center gap-2 px-3 py-2 rounded-xl"
          style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
        >
          <Calendar className="w-4 h-4" style={{ color: 'var(--muted-foreground)' }} />
          <input
            type="date"
            value={selectedDate}
            // HTML statis membawa tanggal build dan React tidak memperbaikinya saat hydration,
            // jadi max baru dipasang setelah data dimuat
            max={loading ? undefined : today}
            disabled={saving}
            aria-label="Tanggal closing"
            onChange={(e) => changeDate(e.target.value)}
            className="bg-transparent text-sm outline-none"
            style={{ color: 'var(--foreground)' }}
          />
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-8 h-8 animate-spin" style={{ color: 'var(--primary)' }} />
        </div>
      ) : data ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2" style={{ color: 'var(--muted-foreground)' }}>
            <Clock className="w-3.5 h-3.5" />
            <span className="text-sm">
              Laporan untuk {format(new Date(data.date + 'T00:00:00'), 'EEEE, d MMMM yyyy', { locale: id })}
            </span>
          </div>

          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            {summaryCards.map(({ label, value, sub, icon: Icon, color, bg }) => (
              <div
                key={label}
                className="rounded-2xl p-4"
                style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
              >
                <div className="flex items-start justify-between mb-3">
                  <p className="text-xs font-medium" style={{ color: 'var(--muted-foreground)' }}>
                    {label}
                  </p>
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: bg }}>
                    <Icon className="w-3.5 h-3.5" style={{ color }} />
                  </div>
                </div>
                <p className="text-xl font-bold" style={{ color: 'var(--foreground)' }}>{value}</p>
                <p className="text-xs mt-1" style={{ color: 'var(--muted-foreground)' }}>{sub}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div
              className="rounded-2xl p-5"
              style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
            >
              <p className="text-sm font-semibold mb-4" style={{ color: 'var(--foreground)' }}>
                Breakdown Metode Pembayaran
              </p>
              <div className="space-y-3">
                {paymentRows.map(({ key, label, icon: Icon, color }) => {
                  const method = data.byPaymentMethod[key as keyof typeof data.byPaymentMethod]
                  if (!method || method.count === 0) return null
                  return (
                    <div key={key} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div
                          className="w-7 h-7 rounded-lg flex items-center justify-center"
                          style={{ background: `${color}18` }}
                        >
                          <Icon className="w-3.5 h-3.5" style={{ color }} />
                        </div>
                        <div>
                          <p className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>{label}</p>
                          <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{method.count} transaksi</p>
                        </div>
                      </div>
                      <p className="text-sm font-bold" style={{ color: 'var(--foreground)' }}>
                        {formatRupiah(method.total)}
                      </p>
                    </div>
                  )
                })}
                {paymentRows.every(({ key }) => {
                  const m = data.byPaymentMethod[key as keyof typeof data.byPaymentMethod]
                  return !m || m.count === 0
                }) && (
                  <p className="text-sm text-center py-4" style={{ color: 'var(--muted-foreground)' }}>
                    Tidak ada transaksi
                  </p>
                )}
              </div>
            </div>

            <div
              className="rounded-2xl p-5"
              style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
            >
              <div className="flex items-center gap-2 mb-4">
                <Banknote className="w-4 h-4" style={{ color: 'var(--primary)' }} />
                <p className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>
                  Rekonsiliasi Kas Tunai
                </p>
              </div>

              {cashRows(data).map(({ label, total }) => (
                <div key={label} className="flex justify-between items-center py-1.5">
                  <span className="text-sm" style={{ color: 'var(--muted-foreground)' }}>{label}</span>
                  <span className="text-sm" style={{ color: 'var(--foreground)' }}>{formatRupiah(total)}</span>
                </div>
              ))}

              <div
                className="flex justify-between items-center py-2.5 mb-3"
                style={{ borderBottom: '1px solid var(--border)' }}
              >
                <span className="text-sm" style={{ color: 'var(--muted-foreground)' }}>
                  Kas tunai dari sistem
                </span>
                <span className="text-sm font-bold" style={{ color: 'var(--foreground)' }}>
                  {formatRupiah(data.expectedCash)}
                </span>
              </div>

              {closable ? (
                <div className="space-y-2">
                  <label
                    htmlFor="actual-cash"
                    className="block text-xs font-semibold"
                    style={{ color: 'var(--muted-foreground)' }}
                  >
                    KAS AKTUAL (HITUNG FISIK)
                  </label>
                  <div
                    className="flex items-center gap-2 px-3 py-2.5 rounded-xl"
                    style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}
                  >
                    <span className="text-sm" style={{ color: 'var(--muted-foreground)' }}>Rp</span>
                    <input
                      id="actual-cash"
                      type="text"
                      inputMode="numeric"
                      placeholder="0"
                      aria-describedby="actual-cash-hint"
                      value={actualCash}
                      disabled={saving}
                      onChange={(e) => setActualCash(formatCashInput(e.target.value))}
                      className="flex-1 min-w-0 bg-transparent text-sm outline-none font-bold"
                      style={{ color: 'var(--foreground)' }}
                    />
                  </div>
                  <p id="actual-cash-hint" className="text-xs" style={{ color: 'var(--muted-foreground)' }}>
                    Hitung uang di laci, kurangi uang awal laci. Uang yang diambil dari laci hari ini ditambahkan lagi.
                  </p>
                </div>
              ) : (
                <p className="text-sm" style={{ color: 'var(--muted-foreground)' }}>
                  Tanggal ini hanya bisa dilihat. Tutup Buku hanya untuk hari ini dan kemarin.
                </p>
              )}

              {closable && count && (
                <div
                  className="flex items-center justify-between mt-3 px-4 py-3 rounded-xl"
                  style={{
                    background: cashDiff === 0
                      ? 'rgba(34,197,94,0.1)'
                      : cashDiff > 0
                        ? 'rgba(59,130,246,0.1)'
                        : 'rgba(239,68,68,0.1)',
                    border: `1px solid ${cashDiff === 0 ? 'rgba(34,197,94,0.2)' : cashDiff > 0 ? 'rgba(59,130,246,0.2)' : 'rgba(239,68,68,0.2)'}`,
                  }}
                >
                  <div className="flex items-center gap-2">
                    {cashDiff === 0
                      ? <CheckCircle2 className="w-4 h-4" style={{ color: '#22c55e' }} />
                      : <XCircle className="w-4 h-4" style={{ color: cashDiff > 0 ? '#3b82f6' : '#ef4444' }} />
                    }
                    <span className="text-sm font-medium" style={{
                      color: cashDiff === 0 ? '#22c55e' : cashDiff > 0 ? '#3b82f6' : '#ef4444'
                    }}>
                      {cashDiff === 0 ? 'Kas sesuai!' : cashDiff > 0 ? 'Kas lebih' : 'Kas kurang'}
                    </span>
                  </div>
                  <span className="text-base font-bold" style={{
                    color: cashDiff === 0 ? '#22c55e' : cashDiff > 0 ? '#3b82f6' : '#ef4444'
                  }}>
                    {formatDifference(cashDiff)}
                  </span>
                </div>
              )}

              {closable && (
                <div className="space-y-2 mt-3">
                  <label
                    htmlFor="closing-notes"
                    className="block text-xs font-semibold"
                    style={{ color: 'var(--muted-foreground)' }}
                  >
                    {cashDiff === 0 ? 'CATATAN (OPSIONAL)' : 'CATATAN (WAJIB KARENA ADA SELISIH)'}
                  </label>
                  <textarea
                    id="closing-notes"
                    rows={2}
                    maxLength={MAX_CLOSING_NOTE}
                    placeholder="Contoh: transfer Bu Sari 50.000"
                    value={notes}
                    disabled={saving}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl text-sm outline-none resize-y"
                    style={{ background: 'var(--muted)', border: '1px solid var(--border)', color: 'var(--foreground)' }}
                  />
                </div>
              )}
            </div>
          </div>

          {data.lastTransaction && (
            <div
              className="rounded-2xl p-4 flex items-center justify-between"
              style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
            >
              <div>
                <p className="text-xs font-semibold mb-1" style={{ color: 'var(--muted-foreground)' }}>
                  TRANSAKSI TERAKHIR
                </p>
                <p className="text-sm font-mono font-bold" style={{ color: 'var(--foreground)' }}>
                  {data.lastTransaction.invoiceNumber}
                </p>
                <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                  {formatShopTime(data.lastTransaction.createdAt)} WITA
                </p>
              </div>
              <p className="text-lg font-bold" style={{ color: 'var(--primary)' }}>
                {formatRupiah(data.lastTransaction.totalAmount)}
              </p>
            </div>
          )}

          {(latestClosing || closable) && (
            <div
              className="rounded-2xl p-5 space-y-4"
              style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
            >
              {latestClosing && (cashChange === 0 ? (
                <div
                  className="flex items-start gap-3 px-4 py-3 rounded-xl"
                  style={{ background: 'var(--success-light)' }}
                >
                  <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: 'var(--success)' }} />
                  <div>
                    <p className="text-sm font-bold" style={{ color: 'var(--foreground)' }}>Closing selesai!</p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                      Ditutup {latestClosing.userName}, {formatShopDate(latestClosing.createdAt)}{' '}
                      {formatShopTime(latestClosing.createdAt)} WITA.
                    </p>
                  </div>
                </div>
              ) : (
                <div
                  role="alert"
                  className="flex items-start gap-3 px-4 py-3 rounded-xl"
                  style={{ background: 'var(--warning-light)', border: '1px solid var(--warning)' }}
                >
                  <TriangleAlert className="w-5 h-5 shrink-0" style={{ color: 'var(--warning)' }} />
                  <div>
                    <p className="text-sm font-bold" style={{ color: 'var(--foreground)' }}>
                      Kas sistem berubah {formatDifference(cashChange)} sejak Tutup Buku terakhir
                    </p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                      Dari {formatRupiah(latestClosing.expectedCash)} menjadi {formatRupiah(data.expectedCash)}.
                      {closable && ' Hitung ulang kas, lalu tekan Tutup Buku lagi.'}
                    </p>
                  </div>
                </div>
              ))}

              {closable && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>
                      {latestClosing ? 'Perlu tutup ulang?' : 'Selesai menghitung kas?'}
                    </p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                      {blocker ?? 'Hasil hitung kas akan disimpan dan tidak bisa diedit.'}
                    </p>
                  </div>
                  <button
                    onClick={closeBook}
                    disabled={blocker !== null || saving}
                    className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold shrink-0 transition-all"
                    style={blocker !== null || saving
                      ? { background: 'var(--muted)', color: 'var(--muted-foreground)' }
                      : { background: 'linear-gradient(135deg, #f97316, #f59e0b)', color: '#fff' }}
                  >
                    {saving
                      ? <Loader2 className="w-4 h-4 animate-spin" />
                      : <CheckCircle2 className="w-4 h-4" />}
                    {saving ? 'Menyimpan...' : 'Tutup Buku'}
                  </button>
                </div>
              )}
            </div>
          )}

          {data.closings && data.closings.length > 0 && <ClosingHistory closings={data.closings} />}

          {data.totalTransactions === 0 && (
            <p className="text-center text-sm py-4" style={{ color: 'var(--muted-foreground)' }}>
              Tidak ada transaksi pada tanggal ini
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <p className="text-sm" style={{ color: 'var(--muted-foreground)' }}>
            Data closing gagal dimuat. Periksa koneksi, lalu muat ulang.
          </p>
          <button
            onClick={() => { setLoading(true); loadClosing(selectedDate) }}
            className="px-4 py-2 rounded-xl text-sm font-semibold"
            style={{ background: 'var(--muted)', color: 'var(--foreground)', border: '1px solid var(--border)' }}
          >
            Muat ulang
          </button>
        </div>
      )}
    </div>

    {dayChanged && (
      <DayChangedModal
        date={selectedDate}
        today={today}
        closable={isClosableDate(selectedDate, now)}
        onStay={stayOnDate}
        onMoveToToday={moveToToday}
      />
    )}
    </>
  )
}
