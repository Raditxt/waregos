import { formatRupiah, formatShopDate, formatShopTime } from '@/lib/format'
import type { DailyClosing } from '@/lib/closing-cash'

const mutedText = { color: 'var(--muted-foreground)' }

export const formatDifference = (amount: number): string =>
  `${amount > 0 ? '+' : ''}${formatRupiah(amount)}`

// Semua hasil Tutup Buku satu tanggal, terbaru dulu. Hanya yang teratas yang berlaku (ADR 0011)
export function ClosingHistory({ closings }: { closings: DailyClosing[] }) {
  return (
    <div
      className="rounded-2xl p-5"
      style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
    >
      <h2 className="text-sm font-semibold mb-2" style={{ color: 'var(--foreground)' }}>
        Hasil Tutup Buku
      </h2>
      <ul>
        {closings.map((closing, index) => (
          <li
            key={closing.id}
            className="py-3 text-sm"
            style={{ borderTop: index > 0 ? '1px solid var(--border)' : undefined }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium break-words" style={{ color: 'var(--foreground)' }}>
                  {closing.userName}
                </p>
                <p className="text-xs" style={mutedText}>
                  {formatShopDate(closing.createdAt)}, {formatShopTime(closing.createdAt)} WITA
                </p>
              </div>
              <span className={`badge shrink-0 ${index === 0 ? 'badge-success' : 'badge-neutral'}`}>
                {index === 0 ? 'Berlaku' : 'Digantikan'}
              </span>
            </div>
            <dl className="grid grid-cols-3 gap-2 mt-2">
              {[
                ['Kas sistem', formatRupiah(closing.expectedCash)],
                ['Kas aktual', formatRupiah(closing.actualCash)],
                ['Selisih', formatDifference(closing.difference)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs" style={mutedText}>{label}</dt>
                  <dd className="font-medium" style={{ color: 'var(--foreground)' }}>{value}</dd>
                </div>
              ))}
            </dl>
            {closing.notes && (
              <p className="mt-2 break-words whitespace-pre-line" style={{ color: 'var(--foreground)' }}>
                <span style={mutedText}>Catatan: </span>{closing.notes}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
