'use client'

import { useState } from 'react'
import { api, getErrorMessage } from '@/lib/api'
import { formatNumber, formatRupiah, parseNumber } from '@/lib/format'
import {
  isBelowCost, packageLabel, parsePackageForm,
  type PackageForm, type ProductPackage,
} from '@/lib/packages'
import { toast } from 'sonner'
import { X, Plus, Pencil, Trash2, Loader2, AlertTriangle, PackageOpen } from 'lucide-react'

interface PackageManagerProps {
  product: {
    id: string
    name: string
    unitSymbol: string
    buyPrice: number | null
    packages: ProductPackage[]
  }
  onClose: () => void
  onChanged: () => void | Promise<void>
}

const emptyForm: PackageForm = {
  name: '', qtyPerPackage: '', canBuy: true, canSell: true, sellPrice: '', barcode: '',
}

const mutedText = { color: 'var(--muted-foreground)' }
const fieldStyle = {
  background: 'var(--muted)',
  border: '1px solid var(--border)',
  color: 'var(--foreground)',
}
const fieldClass = 'w-full px-3 py-2.5 rounded-xl text-sm outline-none'

export function PackageManager({ product, onClose, onChanged }: PackageManagerProps) {
  const [form, setForm] = useState<PackageForm | null>(null)
  // null saat form terbuka = menambah kemasan baru
  const [editingId, setEditingId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const { unitSymbol, buyPrice } = product

  const openAdd = () => {
    setConfirmDeleteId(null)
    setEditingId(null)
    setForm(emptyForm)
  }

  const openEdit = (p: ProductPackage) => {
    setConfirmDeleteId(null)
    setEditingId(p.id)
    setForm({
      name: p.name,
      qtyPerPackage: String(p.qtyPerPackage),
      canBuy: p.canBuy,
      canSell: p.canSell,
      sellPrice: p.sellPrice !== null ? formatNumber(String(Math.round(p.sellPrice))) : '',
      barcode: p.barcode ?? '',
    })
  }

  const handleSave = async () => {
    if (!form) return
    const parsed = parsePackageForm(form)
    if ('error' in parsed) {
      toast.error(parsed.error)
      return
    }
    setBusy(true)
    try {
      const url = `/products/${product.id}/packages`
      if (editingId) {
        await api.patch(`${url}/${editingId}`, parsed.input)
        toast.success('Kemasan diperbarui')
      } else {
        await api.post(url, parsed.input)
        toast.success('Kemasan ditambahkan')
      }
      await onChanged()
      setForm(null)
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async (p: ProductPackage) => {
    setBusy(true)
    try {
      await api.delete(`/products/${product.id}/packages/${p.id}`)
      toast.success('Kemasan dihapus')
      await onChanged()
      setConfirmDeleteId(null)
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const formQty = Number(form?.qtyPerPackage)
  const formPrice = Number(parseNumber(form?.sellPrice ?? ''))
  const formBelowCost =
    !!form?.canSell && formQty >= 2 && formPrice > 0 && isBelowCost(formPrice, buyPrice, formQty)

  return (
    <div
      className="fixed inset-0 z-60 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.6)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl overflow-hidden max-h-[90vh] flex flex-col"
        style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-start justify-between gap-3 px-6 py-4 shrink-0"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div className="min-w-0">
            <h2 className="text-base font-bold" style={{ color: 'var(--foreground)' }}>
              {form ? (editingId ? 'Ubah Kemasan' : 'Tambah Kemasan') : 'Kelola Kemasan'}
            </h2>
            <p className="text-xs mt-0.5 truncate" style={mutedText}>
              {product.name} · satuan dasar {unitSymbol}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg shrink-0" style={mutedText} aria-label="Tutup">
            <X className="w-4 h-4" />
          </button>
        </div>

        {form ? (
          <>
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="pkg-name" className="text-xs font-semibold" style={mutedText}>NAMA KEMASAN *</label>
                  <input
                    id="pkg-name"
                    type="text"
                    autoFocus
                    placeholder="Contoh: Box"
                    maxLength={50}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className={fieldClass}
                    style={fieldStyle}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="pkg-qty" className="text-xs font-semibold" style={mutedText}>ISI ({unitSymbol}) *</label>
                  <input
                    id="pkg-qty"
                    type="number"
                    min="2"
                    placeholder="Minimal 2"
                    value={form.qtyPerPackage}
                    disabled={editingId !== null}
                    onChange={(e) => setForm({ ...form, qtyPerPackage: e.target.value })}
                    className={`${fieldClass} disabled:opacity-60 disabled:cursor-not-allowed`}
                    style={fieldStyle}
                  />
                </div>
              </div>
              {editingId && (
                <p className="text-xs" style={mutedText}>
                  Isi tidak bisa diubah. Hapus kemasan ini, lalu buat yang baru.
                </p>
              )}

              <div className="flex gap-5">
                {([['canBuy', 'Bisa dibeli'], ['canSell', 'Bisa dijual']] as const).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 text-sm cursor-pointer"
                    style={{ color: 'var(--foreground)' }}
                  >
                    <input
                      type="checkbox"
                      checked={form[key]}
                      onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
                      className="w-4 h-4"
                      style={{ accentColor: 'var(--primary)' }}
                    />
                    {label}
                  </label>
                ))}
              </div>

              {form.canSell && (
                <div className="space-y-1.5">
                  <label htmlFor="pkg-price" className="text-xs font-semibold" style={mutedText}>HARGA JUAL PER KEMASAN *</label>
                  <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl" style={fieldStyle}>
                    <span className="text-xs" style={mutedText}>Rp</span>
                    <input
                      id="pkg-price"
                      type="text"
                      inputMode="numeric"
                      placeholder="0"
                      value={form.sellPrice}
                      onChange={(e) => setForm({ ...form, sellPrice: formatNumber(e.target.value) })}
                      className="flex-1 min-w-0 bg-transparent text-sm outline-none"
                      style={{ color: 'var(--foreground)' }}
                    />
                  </div>
                  {formBelowCost && buyPrice !== null && (
                    <p className="flex items-start gap-1.5 text-xs" style={{ color: 'var(--warning)' }}>
                      <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                      Harga ini tidak lebih dari modal {formQty} {unitSymbol} ({formatRupiah(Math.round(buyPrice * formQty))}).
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="pkg-barcode" className="text-xs font-semibold" style={mutedText}>BARCODE KEMASAN</label>
                <input
                  id="pkg-barcode"
                  type="text"
                  placeholder="Opsional"
                  maxLength={100}
                  value={form.barcode}
                  onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                  className={fieldClass}
                  style={fieldStyle}
                />
              </div>
            </div>

            <div className="flex gap-3 px-6 py-4 shrink-0" style={{ borderTop: '1px solid var(--border)' }}>
              <button
                onClick={() => setForm(null)}
                disabled={busy}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium"
                style={fieldStyle}
              >
                Batal
              </button>
              <button
                onClick={handleSave}
                disabled={busy}
                className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2"
                style={{ background: 'linear-gradient(135deg, #f97316, #f59e0b)', opacity: busy ? 0.6 : 1 }}
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                Simpan Kemasan
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-2">
              {product.packages.length === 0 ? (
                <div className="text-center py-6">
                  <PackageOpen className="w-7 h-7 mx-auto mb-1.5" style={mutedText} />
                  <p className="text-sm" style={mutedText}>
                    Belum ada kemasan. Produk ini dibeli dan dijual per {unitSymbol}.
                  </p>
                </div>
              ) : (
                product.packages.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-2 px-3 py-2.5 rounded-xl"
                    style={{ background: 'var(--muted)' }}
                  >
                    {confirmDeleteId === p.id ? (
                      <>
                        <p className="flex-1 min-w-0 text-sm" style={{ color: 'var(--foreground)' }}>
                          Hapus &quot;{packageLabel(p.name, p.qtyPerPackage)}&quot;?
                        </p>
                        <button
                          onClick={() => handleDelete(p)}
                          disabled={busy}
                          className="px-3 py-1 rounded-lg text-xs font-bold text-white flex items-center gap-1"
                          style={{ background: 'var(--error)', opacity: busy ? 0.6 : 1 }}
                        >
                          {busy && <Loader2 className="w-3 h-3 animate-spin" />}
                          Hapus
                        </button>
                        <button
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={busy}
                          className="px-3 py-1 rounded-lg text-xs font-medium"
                          style={{ background: 'var(--card)', color: 'var(--foreground)', border: '1px solid var(--border)' }}
                        >
                          Batal
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate" style={{ color: 'var(--foreground)' }}>
                            {packageLabel(p.name, p.qtyPerPackage)} {unitSymbol}
                            {p.canSell && p.sellPrice !== null && ` · ${formatRupiah(p.sellPrice)}`}
                          </p>
                          <p className="text-xs mt-0.5 truncate" style={mutedText}>
                            {[p.canBuy && 'Bisa dibeli', p.canSell && 'Bisa dijual', p.barcode].filter(Boolean).join(' · ')}
                          </p>
                          {p.canSell && p.sellPrice !== null && isBelowCost(p.sellPrice, buyPrice, p.qtyPerPackage) && (
                            <p className="flex items-center gap-1 text-xs mt-0.5" style={{ color: 'var(--warning)' }}>
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              Harga jual tidak lebih dari modal
                            </p>
                          )}
                        </div>
                        <button
                          onClick={() => openEdit(p)}
                          disabled={busy}
                          className="p-1.5 rounded-lg shrink-0"
                          style={mutedText}
                          title="Ubah kemasan"
                          aria-label={`Ubah ${packageLabel(p.name, p.qtyPerPackage)}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setConfirmDeleteId(p.id)}
                          disabled={busy}
                          className="p-1.5 rounded-lg shrink-0"
                          style={mutedText}
                          title="Hapus kemasan"
                          aria-label={`Hapus ${packageLabel(p.name, p.qtyPerPackage)}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="px-6 py-4 shrink-0" style={{ borderTop: '1px solid var(--border)' }}>
              <button
                onClick={openAdd}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm font-bold text-white"
                style={{ background: 'linear-gradient(135deg, #f97316, #f59e0b)' }}
              >
                <Plus className="w-4 h-4" />
                Tambah Kemasan
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
