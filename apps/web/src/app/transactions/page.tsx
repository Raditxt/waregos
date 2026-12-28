'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { api, getErrorMessage } from '@/lib/api'
import { cancelOption } from '@/lib/cancellation'
import { formatRupiah, formatShopTime } from '@/lib/format'
import { shopDateString } from '@waregos/utils'
import type { TransactionDto } from '@waregos/types'
import { isAxiosError } from 'axios'
import { toast } from 'sonner'
import { Calendar, Info, Loader2, ReceiptText } from 'lucide-react'
import { CancelNoteModal } from './cancel-note-modal'
import { METHOD_LABEL } from './labels'

const PAGE_SIZE = '30'

const STATUS_BADGE: Record<TransactionDto['status'], { label: string; className: string }> = {
  COMPLETED: { label: 'Selesai', className: 'badge-success' },
  CANCELLED: { label: 'Dibatalkan', className: 'badge-error' },
  REFUNDED: { label: 'Dikembalikan', className: 'badge-neutral' },
}

const mutedText = { color: 'var(--muted-foreground)' }
const cardStyle = { background: 'var(--card)', border: '1px solid var(--border)' }

function OutlineButton({
  onClick, disabled, children,
}: { onClick?: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition-all disabled:opacity-50"
      style={{ background: 'var(--muted)', color: 'var(--foreground)', border: '1px solid var(--border)' }}
    >
      {children}
    </button>
  )
}

export default function TransactionsPage() {
  const now = new Date()
  const today = shopDateString(now)
  const [selectedDate, setSelectedDate] = useState(today)
  const [notes, setNotes] = useState<TransactionDto[]>([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const latestRequest = useRef(0)

  const [cancelTarget, setCancelTarget] = useState<TransactionDto | null>(null)
  const [cancelling, setCancelling] = useState(false)

  const fetchNotes = useCallback(async (p = 1) => {
    // Balasan untuk tanggal atau halaman lama tidak boleh menimpa yang baru
    const request = ++latestRequest.current
    setLoading(true)
    try {
      const res = await api.get('/transactions', {
        params: { dateFrom: selectedDate, dateTo: selectedDate, page: String(p), limit: PAGE_SIZE },
      })
      if (request !== latestRequest.current) return
      setNotes(res.data.data)
      setTotal(res.data.meta.total)
      setTotalPages(res.data.meta.totalPages)
      setPage(p)
      setLoadFailed(false)
    } catch (err) {
      if (request !== latestRequest.current) return
      // Daftar lama disembunyikan: statusnya mungkin sudah tidak benar
      setLoadFailed(true)
      setPage(p)
      toast.error(`Gagal memuat daftar nota. ${getErrorMessage(err)}`)
    } finally {
      if (request === latestRequest.current) setLoading(false)
    }
  }, [selectedDate])

  useEffect(() => {
    const run = async () => { await fetchNotes() }
    run()
  }, [fetchNotes])

  const handleCancel = async () => {
    if (!cancelTarget) return
    // Halaman bisa dibiarkan terbuka lewat tengah malam, jadi tanggal dicek lagi di sini
    if (cancelOption(cancelTarget, new Date()) !== 'ALLOWED') {
      toast.error('Hari sudah berganti (WITA). Nota tunai ini tidak bisa dibatalkan dari sini, lapor ke Raditya.')
      setCancelTarget(null)
      await fetchNotes(page)
      return
    }

    setCancelling(true)
    try {
      await api.patch(`/transactions/${cancelTarget.id}/cancel`)
      toast.success(`Nota ${cancelTarget.invoiceNumber} dibatalkan`)
    } catch (err) {
      // Tanpa balasan, pembatalan mungkin sudah masuk
      const noResponse = isAxiosError(err) && !err.response
      toast.error(
        noResponse
          ? 'Koneksi terputus. Cek status nota di daftar sebelum mencoba lagi.'
          : getErrorMessage(err),
        { duration: 10000 }
      )
    } finally {
      setCancelling(false)
      setCancelTarget(null)
      await fetchNotes(page)
    }
  }

  // Selama modal terbuka, halaman di belakangnya juga tidak bisa dicapai dengan keyboard.
  // Kontrolnya ikut dimatikan selama proses, untuk browser lama yang belum mengenal inert.
  const modalOpen = cancelTarget !== null
  const hasReportOnly = notes.some((note) => cancelOption(note, now) === 'REPORT')

  return (
    <div className="space-y-6">
      <div inert={modalOpen} className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--foreground)' }}>
            Daftar Nota
          </h1>
          <p className="text-sm mt-0.5" style={mutedText}>
            Lihat nota penjualan dan batalkan yang salah
          </p>
        </div>
        <label className="flex items-center gap-2 px-3 py-2 rounded-xl" style={cardStyle}>
          <Calendar className="w-4 h-4" style={mutedText} />
          <span className="sr-only">Tanggal nota</span>
          <input
            type="date"
            value={selectedDate}
            // Kosong saat memuat supaya max dari tanggal build di HTML statis tidak tersisa (lihat Closing)
            max={loading ? undefined : today}
            disabled={cancelling}
            // Tanggal kosong akan memuat nota dari semua tanggal
            onChange={(e) => { if (e.target.value) setSelectedDate(e.target.value) }}
            className="bg-transparent text-sm outline-none"
            style={{ color: 'var(--foreground)' }}
          />
        </label>
      </div>

      <div inert={modalOpen} className="rounded-2xl p-3 sm:p-5" style={cardStyle}>
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <Loader2 className="w-8 h-8 animate-spin" style={{ color: 'var(--primary)' }} />
            <p className="text-sm" style={mutedText}>Memuat daftar nota...</p>
          </div>
        ) : loadFailed ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <p className="text-sm" style={mutedText}>Daftar nota gagal dimuat</p>
            <OutlineButton onClick={() => fetchNotes(page)}>Muat Ulang</OutlineButton>
          </div>
        ) : notes.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center py-16 rounded-xl gap-3"
            style={{ background: 'var(--muted)' }}
          >
            <ReceiptText className="w-10 h-10" style={mutedText} />
            <p className="text-sm" style={mutedText}>Tidak ada nota pada tanggal ini</p>
          </div>
        ) : (
          <>
            <p className="text-xs px-2 mb-2" style={mutedText}>{total} nota, jam dalam WITA</p>
            {hasReportOnly && (
              <div
                className="flex items-start gap-2 px-3 py-2.5 mb-2 rounded-xl text-sm"
                style={{ background: 'var(--muted)', color: 'var(--foreground)' }}
              >
                <Info className="w-4 h-4 mt-0.5 shrink-0" style={mutedText} />
                <p>
                  Nota tunai sebelum hari ini tidak bisa dibatalkan dari sini karena kasnya sudah dihitung.
                  Catat nomor notanya, lalu lapor ke Raditya.
                </p>
              </div>
            )}
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs" style={{ ...mutedText, borderBottom: '1px solid var(--border)' }}>
                  <th className="text-left py-3 px-2 font-medium">Nota</th>
                  <th className="hidden sm:table-cell text-left py-3 px-2 font-medium">Metode</th>
                  <th className="hidden sm:table-cell text-left py-3 px-2 font-medium">Status</th>
                  <th className="text-right py-3 px-2 font-medium">Total</th>
                  <th className="hidden sm:table-cell py-3 px-2"><span className="sr-only">Aksi</span></th>
                </tr>
              </thead>
              <tbody>
                {notes.map((note) => {
                  const method = <span className="badge badge-neutral">{METHOD_LABEL[note.paymentMethod]}</span>
                  const status = (
                    <span className={`badge ${STATUS_BADGE[note.status].className}`}>
                      {STATUS_BADGE[note.status].label}
                    </span>
                  )
                  const option = cancelOption(note, now)
                  const action = option === 'ALLOWED' ? (
                    <button
                      onClick={() => setCancelTarget(note)}
                      disabled={cancelling}
                      className="px-3 py-2 rounded-xl text-sm font-semibold whitespace-nowrap"
                      style={{ background: 'var(--error-light)', color: 'var(--error)' }}
                      aria-label={`Batalkan nota ${note.invoiceNumber}`}
                    >
                      Batalkan
                    </button>
                  ) : option === 'REPORT' ? (
                    <span className="text-xs whitespace-nowrap" style={mutedText}>Lapor ke Raditya</span>
                  ) : null
                  return (
                    <tr key={note.id} className="align-top" style={{ borderBottom: '1px solid var(--border)' }}>
                      <td className="py-3 px-2">
                        <p className="text-xs font-mono font-semibold" style={{ color: 'var(--foreground)' }}>
                          {note.invoiceNumber}
                        </p>
                        <p className="text-xs mt-0.5" style={mutedText}>
                          {formatShopTime(note.createdAt)} · {note.userName}
                        </p>
                        {/* Di HP, metode dan status pindah ke sini, dan aksi ke bawah total, supaya muat tanpa digeser */}
                        <div className="flex flex-wrap gap-1 mt-1.5 sm:hidden">{method}{status}</div>
                      </td>
                      <td className="hidden sm:table-cell py-3 px-2">{method}</td>
                      <td className="hidden sm:table-cell py-3 px-2">{status}</td>
                      <td
                        className="py-3 px-2 text-right font-semibold whitespace-nowrap"
                        style={{ color: 'var(--foreground)' }}
                      >
                        {formatRupiah(note.totalAmount)}
                        {action && <div className="mt-2 font-normal sm:hidden">{action}</div>}
                      </td>
                      <td className="hidden sm:table-cell py-3 px-2 text-right">{action}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {totalPages > 1 && (
              <div className="flex items-center justify-between mt-4 pt-4">
                <p className="text-sm" style={mutedText}>Halaman {page} dari {totalPages}</p>
                <div className="flex gap-2">
                  <OutlineButton disabled={cancelling || page <= 1} onClick={() => fetchNotes(page - 1)}>
                    Sebelumnya
                  </OutlineButton>
                  <OutlineButton disabled={cancelling || page >= totalPages} onClick={() => fetchNotes(page + 1)}>
                    Berikutnya
                  </OutlineButton>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {cancelTarget && (
        <CancelNoteModal
          note={cancelTarget}
          cancelling={cancelling}
          onConfirm={handleCancel}
          onClose={() => setCancelTarget(null)}
        />
      )}
    </div>
  )
}
