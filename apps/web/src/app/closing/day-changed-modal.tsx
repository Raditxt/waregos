import { useEffect, useRef } from 'react'
import { formatShopDate } from '@/lib/format'

// Tab dibiarkan terbuka lewat tengah malam: pengguna memilih tanggal hitungannya sendiri
export function DayChangedModal({
  date, today, closable, onStay, onMoveToToday,
}: {
  date: string
  today: string
  closable: boolean
  onStay: () => void
  onMoveToToday: () => void
}) {
  const dialogRef = useRef<HTMLDivElement>(null)
  useEffect(() => { dialogRef.current?.focus() }, [])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.6)' }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="day-changed-title"
        aria-describedby="day-changed-body"
        className="w-full max-w-md rounded-2xl p-5 space-y-4 outline-none"
        style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
      >
        <h2 id="day-changed-title" className="text-base font-bold" style={{ color: 'var(--foreground)' }}>
          Hari sudah berganti
        </h2>
        <div id="day-changed-body" className="space-y-2 text-sm" style={{ color: 'var(--foreground)' }}>
          <p>
            Closing ini masih untuk <strong>{formatShopDate(date)}</strong>, sekarang sudah{' '}
            <strong>{formatShopDate(today)}</strong> (WITA).
          </p>
          <p style={{ color: 'var(--muted-foreground)' }}>
            {closable
              ? 'Pilih tanggal kas yang kamu hitung. Isian tidak hilang dan belum ada yang disimpan. Setelah memilih, periksa angkanya lalu tekan Tutup Buku.'
              : 'Tanggal lama sudah tidak bisa ditutup. Isian tidak hilang.'}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <button
            onClick={onStay}
            className="py-2.5 px-3 rounded-xl text-sm font-semibold"
            style={{ background: 'var(--muted)', color: 'var(--foreground)', border: '1px solid var(--border)' }}
          >
            {closable ? 'Tutup tanggal kemarin' : 'Tetap lihat'}, {formatShopDate(date)}
          </button>
          <button
            onClick={onMoveToToday}
            className="py-2.5 px-3 rounded-xl text-sm font-semibold"
            style={{ background: 'var(--muted)', color: 'var(--foreground)', border: '1px solid var(--border)' }}
          >
            Pindah ke hari ini, {formatShopDate(today)}
          </button>
        </div>
      </div>
    </div>
  )
}
