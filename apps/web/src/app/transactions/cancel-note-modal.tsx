import { useEffect, useRef } from 'react'
import { formatRupiah, formatShopDate, formatShopTime } from '@/lib/format'
import { packageLabel } from '@/lib/packages'
import type { TransactionDto, TransactionItemDto } from '@waregos/types'
import { Loader2, Undo2 } from 'lucide-react'
import { METHOD_LABEL } from './labels'

const mutedText = { color: 'var(--muted-foreground)' }

const soldQuantity = (item: TransactionItemDto): string =>
  item.packageName !== null && item.qtyPerPackage !== null
    ? `${item.packageQuantity} × ${packageLabel(item.packageName, item.qtyPerPackage)}`
    : String(item.quantity)

export function CancelNoteModal({
  note, cancelling, onConfirm, onClose,
}: {
  note: TransactionDto
  cancelling: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDivElement>(null)
  useEffect(() => { dialogRef.current?.focus() }, [])

  const total = formatRupiah(note.totalAmount)
  const details = [
    ['Nomor nota', note.invoiceNumber],
    ['Waktu', `${formatShopDate(note.createdAt)}, ${formatShopTime(note.createdAt)} WITA`],
    ['Metode', METHOD_LABEL[note.paymentMethod]],
    ['Total', total],
  ]

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.6)' }}
      onClick={() => { if (!cancelling) onClose() }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-note-title"
        className="w-full max-w-md rounded-2xl max-h-[85vh] flex flex-col outline-none"
        style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2
          id="cancel-note-title"
          className="text-base font-bold px-5 py-4 shrink-0"
          style={{ color: 'var(--foreground)', borderBottom: '1px solid var(--border)' }}
        >
          Batalkan nota ini?
        </h2>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-sm" style={{ color: 'var(--foreground)' }}>
          <dl className="space-y-1.5">
            {details.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="shrink-0" style={mutedText}>{label}</dt>
                <dd className="text-right font-medium">{value}</dd>
              </div>
            ))}
          </dl>

          <div>
            <p className="mb-1.5" style={mutedText}>Barang yang kembali ke stok</p>
            <ul className="space-y-2">
              {note.items.map((item) => (
                <li key={item.id} className="flex justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-medium break-words">{item.productName}</p>
                    <p className="text-xs" style={mutedText}>
                      {soldQuantity(item)} @ {formatRupiah(item.sellPrice)}
                    </p>
                  </div>
                  <span className="shrink-0">{formatRupiah(item.subtotal)}</span>
                </li>
              ))}
            </ul>
          </div>

          <div
            className="flex items-start gap-2 px-3 py-2.5 rounded-xl"
            style={{ background: 'var(--error-light)' }}
          >
            <Undo2 className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--error)' }} />
            <p>
              {note.paymentMethod === 'DEBT' ? (
                <><strong>Hutang berkurang {total}.</strong> Omzet tanggal nota ikut turun.</>
              ) : (
                <><strong>Kembalikan {total}</strong> ke pembeli. Kas di Closing ikut turun.</>
              )}
              {' '}Pembatalan ini permanen.
            </p>
          </div>
        </div>

        <div className="flex gap-3 px-5 py-4 shrink-0" style={{ borderTop: '1px solid var(--border)' }}>
          <button
            onClick={onClose}
            disabled={cancelling}
            className="flex-1 py-2.5 rounded-xl text-sm font-medium disabled:opacity-50"
            style={{ background: 'var(--muted)', color: 'var(--foreground)', border: '1px solid var(--border)' }}
          >
            Kembali
          </button>
          <button
            onClick={onConfirm}
            disabled={cancelling}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-60"
            style={{ background: 'var(--error)' }}
          >
            {cancelling && <Loader2 className="w-4 h-4 animate-spin" />}
            Ya, Batalkan Nota
          </button>
        </div>
      </div>
    </div>
  )
}
