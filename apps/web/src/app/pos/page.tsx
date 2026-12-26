'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { AxiosError } from 'axios'
import { api, getErrorMessage } from '@/lib/api'
import { formatRupiah, formatNumber, parseNumber } from '@/lib/format'
import { newUuid } from '@/lib/uuid'
import {
  addLine, applyPriceChanges, cartFingerprint, cartTotal, changeQuantity, isLineBelowCost, lineKey,
  lineLabel, lineTotal, removeLine, saleOptions, toSaleItems,
  type CartLine, type CartResult, type PriceChange, type SaleProduct,
} from '@/lib/cart'
import { receiptLine, type ReceiptItem } from '@/lib/receipt'
import { MAX_TRANSACTION_ITEMS } from '@waregos/utils'
import { toast } from 'sonner'
import { format } from 'date-fns'
import { id } from 'date-fns/locale'
import {
  Search, X, Plus, Minus, Trash2, CheckCircle2,
  ShoppingCart, Loader2, CreditCard, Banknote,
  Receipt, Clock, AlertCircle
} from 'lucide-react'

interface Product extends SaleProduct {
  categoryName: string | null
  // Diisi kalau produk ditemukan lewat barcode kemasannya
  scannedPackageId?: string
}

interface Receipt {
  invoiceNumber: string
  items: ReceiptItem[]
  totalAmount: number
  paidAmount: number
  changeAmount: number
  paymentMethod: string
  customerName?: string
  createdAt: string
}

type PaymentMethod = 'CASH' | 'DEBT'

const PAYMENT_METHODS: {
  key: PaymentMethod
  label: string
  icon: typeof Banknote
  color: string
}[] = [
  { key: 'CASH', label: 'Tunai', icon: Banknote, color: '#22c55e' },
  { key: 'DEBT', label: 'Hutang', icon: CreditCard, color: '#f59e0b' },
]

// Daftar baris yang harganya berubah pada 409 PRICE_CHANGED; null untuk error lain
const priceChangesFrom = (err: unknown): PriceChange[] | null => {
  const data = err instanceof AxiosError ? err.response?.data : null
  return data?.error === 'PRICE_CHANGED' && Array.isArray(data.changes) ? data.changes : null
}

// GET /products?search= tidak mencari barcode kemasan, jadi barcode persis dicoba terpisah
const findByBarcode = async (barcode: string): Promise<Product[]> => {
  try {
    const res = await api.get(`/products/barcode/${encodeURIComponent(barcode)}`)
    const { product, package: pkg } = res.data.data
    return [{ ...product, scannedPackageId: pkg?.id }]
  } catch {
    return []
  }
}

export default function PosPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<Product[]>([])
  const [searching, setSearching] = useState(false)
  const [cart, setCart] = useState<CartLine[]>([])
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH')
  const [paidAmount, setPaidAmount] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [customerSuggestions, setCustomerSuggestions] = useState<string[]>([])
  const [isCheckingOut, setIsCheckingOut] = useState(false)
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [lastSaved, setLastSaved] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const searchTimer = useRef<NodeJS.Timeout | null>(null)
  const customerTimer = useRef<NodeJS.Timeout | null>(null)

  // Hanya jawaban untuk pencarian terakhir yang ditampilkan
  const searchSeq = useRef(0)

  const checkoutKeyRef = useRef<{ key: string; fingerprint: string } | null>(null)

  const totalAmount = cartTotal(cart)
  const paidAmountNum = Number(parseNumber(paidAmount))
  const change = paidAmountNum - totalAmount
  const isMarginViolation = cart.some(isLineBelowCost)
  const hasPriceChange = cart.some(i => i.previousPrice !== undefined)

  const searchOptions = searchResults.flatMap(p =>
    saleOptions(p, p.scannedPackageId).map(option => ({
      option,
      categoryName: p.categoryName,
      outOfStock: p.stock < option.qtyPerPackage,
    }))
  )

  const searchProducts = useCallback(async (q: string) => {
    const seq = ++searchSeq.current
    if (!q.trim()) {
      setSearchResults([])
      setSearching(false)
      return
    }
    setSearching(true)
    try {
      const res = await api.get('/products', { params: { search: q, limit: 8 } })
      let found: Product[] = res.data.data ?? []
      if (found.length === 0) found = await findByBarcode(q.trim())
      if (seq === searchSeq.current) setSearchResults(found)
    } catch {
      if (seq === searchSeq.current) setSearchResults([])
    } finally {
      if (seq === searchSeq.current) setSearching(false)
    }
  }, [])

  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => searchProducts(searchQuery), 300)
    return () => { if (searchTimer.current) clearTimeout(searchTimer.current) }
  }, [searchQuery, searchProducts])

  useEffect(() => {
    if (paymentMethod !== 'DEBT' || customerName.length < 2) {
      const t = setTimeout(() => setCustomerSuggestions([]), 0)
      return () => clearTimeout(t)
    }
    if (customerTimer.current) clearTimeout(customerTimer.current)
    customerTimer.current = setTimeout(async () => {
      try {
        const res = await api.get('/debts/search', { params: { q: customerName } })
        setCustomerSuggestions(res.data.data ?? [])
      } catch {
        setCustomerSuggestions([])
      }
    }, 300)
    return () => { if (customerTimer.current) clearTimeout(customerTimer.current) }
  }, [customerName, paymentMethod])

  // Batas yang sama ditegakkan API; di sini supaya kasir tahu sebelum membayar
  const applyResult = (result: CartResult, line: CartLine): boolean => {
    // Keranjang dikosongkan setelah pembayaran berhasil, jadi perubahan di tengahnya akan hilang
    if (isCheckingOut) return false
    setCart(result.cart)
    if (!result.error) return true
    toast.error(
      result.error === 'LIMIT'
        ? `Keranjang sudah berisi ${MAX_TRANSACTION_ITEMS} baris. Selesaikan transaksi ini dulu, lalu lanjutkan di transaksi baru.`
        : `Stok ${line.name} tidak mencukupi (stok ${line.stock} ${line.unitSymbol})`
    )
    return false
  }

  const addToCart = (option: CartLine) => {
    if (!applyResult(addLine(cart, option), option)) return
    setSearchQuery('')
    setSearchResults([])
    searchRef.current?.focus()
  }

  const updateQty = (line: CartLine, delta: number) => {
    applyResult(changeQuantity(cart, lineKey(line), delta), line)
  }

  const removeFromCart = (line: CartLine) => {
    if (isCheckingOut) return
    setCart(prev => removeLine(prev, lineKey(line)))
  }

  const handleSelectPaymentMethod = (method: PaymentMethod) => {
    if (method === paymentMethod) return
    setPaymentMethod(method)
  }

  const quickPay = (total: number): number[] => {
    const vals = new Set([
      total,
      Math.ceil(total / 5000) * 5000,
      Math.ceil(total / 10000) * 10000,
      Math.ceil(total / 50000) * 50000,
      Math.ceil(total / 100000) * 100000,
    ])
    return [...vals].filter(v => v >= total).sort((a, b) => a - b).slice(0, 4)
  }

  const handleCheckout = async () => {
    if (cart.length === 0) return
    if (isMarginViolation) { toast.error('Ada produk dengan harga jual ≤ harga beli'); return }
    if (paymentMethod === 'CASH' && paidAmountNum < totalAmount) {
      toast.error('Uang bayar kurang dari total')
      return
    }
    if (paymentMethod === 'DEBT' && !customerName.trim()) {
      toast.error('Nama pelanggan wajib diisi untuk transaksi hutang')
      return
    }

    setIsCheckingOut(true)
    const fingerprint = JSON.stringify([
      paymentMethod,
      customerName.trim(),
      cartFingerprint(cart),
    ])
    let attempt = checkoutKeyRef.current
    if (!attempt || attempt.fingerprint !== fingerprint) {
      attempt = { key: newUuid(), fingerprint }
      checkoutKeyRef.current = attempt
    }

    try {
      const res = await api.post('/transactions', {
        items: toSaleItems(cart),
        paymentMethod,
        paidAmount: paymentMethod === 'CASH' ? paidAmountNum : 0,
        customerName: paymentMethod === 'DEBT' ? customerName.trim() : undefined,
        idempotencyKey: attempt.key,
      })

      const trx = res.data.data
      setReceipt({
        invoiceNumber: trx.invoiceNumber,
        items: trx.items,
        totalAmount: trx.totalAmount,
        paidAmount: trx.paidAmount,
        changeAmount: trx.changeAmount,
        paymentMethod: trx.paymentMethod,
        customerName: paymentMethod === 'DEBT' ? customerName : undefined,
        createdAt: trx.createdAt,
      })
      setLastSaved(format(new Date(), 'HH:mm:ss'))
      setCart([])
      setPaidAmount('')
      setCustomerName('')
      setPaymentMethod('CASH')
      checkoutKeyRef.current = null
    } catch (err) {
      // Harga berubah: perbarui dan tandai barisnya. Kasir yang menekan bayar lagi.
      const changes = priceChangesFrom(err)
      if (changes) setCart(prev => applyPriceChanges(prev, changes))
      toast.error(getErrorMessage(err))
    } finally {
      setIsCheckingOut(false)
    }
  }

  return (
    <div className="flex flex-col lg:flex-row gap-4 h-[calc(100vh-7rem)]">

      <div className="flex flex-col flex-1 min-w-0 gap-3">

        {lastSaved && (
          <div
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium"
            style={{ background: 'rgba(34,197,94,0.1)', color: '#22c55e', border: '1px solid rgba(34,197,94,0.2)' }}
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            Transaksi terakhir tersimpan: {lastSaved}
          </div>
        )}

        <div className="relative">
          <div
            className="flex items-center gap-2 px-3 py-2.5 rounded-xl"
            style={{
              background: 'var(--card)',
              border: '1.5px solid var(--border)',
            }}
          >
            {searching
              ? <Loader2 className="w-4 h-4 animate-spin shrink-0" style={{ color: 'var(--muted-foreground)' }} />
              : <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--muted-foreground)' }} />
            }
            <input
              ref={searchRef}
              type="text"
              placeholder="Cari produk atau scan barcode..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 bg-transparent text-sm outline-none"
              style={{ color: 'var(--foreground)' }}
              autoFocus
            />
            {searchQuery && (
              <button onClick={() => { setSearchQuery(''); setSearchResults([]) }}>
                <X className="w-4 h-4" style={{ color: 'var(--muted-foreground)' }} />
              </button>
            )}
          </div>

          {searchResults.length > 0 && (
            <div
              className="absolute top-full left-0 right-0 mt-1 rounded-xl overflow-y-auto z-20"
              style={{
                maxHeight: 'min(26rem, 60vh)',
                background: 'var(--card)',
                border: '1px solid var(--border)',
                boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
              }}
            >
              {searchOptions.map(({ option, categoryName, outOfStock }) => (
                <button
                  key={lineKey(option)}
                  onClick={() => addToCart(option)}
                  disabled={outOfStock}
                  className="w-full flex items-center justify-between px-4 py-3 text-left transition-colors text-sm"
                  style={{ borderBottom: '1px solid var(--border)' }}
                  onMouseEnter={(e) => {
                    if (!outOfStock) e.currentTarget.style.background = 'var(--muted)'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent'
                  }}
                >
                  <div>
                    <p className="font-medium" style={{
                      color: outOfStock ? 'var(--muted-foreground)' : 'var(--foreground)'
                    }}>
                      {lineLabel(option)}{option.packageId === null && ` · ${option.unitSymbol}`}
                    </p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                      Stok: {option.stock} {option.unitSymbol}
                      {categoryName && ` · ${categoryName}`}
                    </p>
                  </div>
                  <div className="text-right shrink-0 ml-4">
                    <p className="font-bold" style={{ color: 'var(--primary)' }}>
                      {formatRupiah(option.sellPrice)}
                    </p>
                    {outOfStock && (
                      <span className="text-xs" style={{ color: 'var(--error)' }}>
                        {option.stock <= 0 ? 'Habis' : 'Stok kurang'}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div
          className="flex-1 rounded-2xl overflow-hidden flex flex-col"
          style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
        >
          <div
            className="flex items-center justify-between px-4 py-3 shrink-0"
            style={{ borderBottom: '1px solid var(--border)' }}
          >
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4" style={{ color: 'var(--primary)' }} />
              <span className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>
                Keranjang
              </span>
              {cart.length > 0 && (
                <span
                  className="text-xs font-bold px-1.5 py-0.5 rounded-full"
                  style={{ background: 'var(--primary)', color: '#fff' }}
                >
                  {cart.length}
                </span>
              )}
            </div>
            {cart.length > 0 && (
              <button
                onClick={() => setCart([])}
                className="flex items-center gap-1 text-xs px-2 py-1 rounded-lg transition-colors"
                style={{ color: 'var(--error)' }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'var(--error-light)'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent'
                }}
              >
                <Trash2 className="w-3 h-3" />
                Kosongkan
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto">
            {cart.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full gap-3 py-12">
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center"
                  style={{ background: 'var(--muted)' }}
                >
                  <ShoppingCart className="w-6 h-6" style={{ color: 'var(--muted-foreground)' }} />
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>
                    Keranjang kosong
                  </p>
                  <p className="text-xs mt-1" style={{ color: 'var(--muted-foreground)' }}>
                    Cari produk di atas untuk memulai transaksi
                  </p>
                </div>
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
                {cart.map((item) => {
                  const isViolation = isLineBelowCost(item)
                  const priceChanged = item.previousPrice !== undefined
                  return (
                    <div
                      key={lineKey(item)}
                      className="flex items-center gap-3 px-4 py-3"
                      style={{
                        background: isViolation
                          ? 'rgba(239,68,68,0.05)'
                          : priceChanged ? 'rgba(245,158,11,0.1)' : undefined,
                      }}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium truncate" style={{ color: 'var(--foreground)' }}>
                            {lineLabel(item)}
                          </p>
                          {isViolation && (
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--error)' }} />
                          )}
                        </div>
                        <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
                          {formatRupiah(item.sellPrice)} / {item.packageName ?? item.unitSymbol}
                        </p>
                        {item.previousPrice !== undefined && (
                          <p className="text-xs mt-0.5 font-semibold" style={{ color: 'var(--warning)' }}>
                            Harga berubah, sebelumnya {formatRupiah(item.previousPrice)}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => updateQty(item, -1)}
                          className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
                          style={{ background: 'var(--muted)', color: 'var(--foreground)' }}
                          onMouseEnter={(e) => e.currentTarget.style.background = 'var(--border)'}
                          onMouseLeave={(e) => e.currentTarget.style.background = 'var(--muted)'}
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span
                          className="w-8 text-center text-sm font-bold"
                          style={{ color: 'var(--foreground)' }}
                        >
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => updateQty(item, 1)}
                          className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
                          style={{ background: 'var(--muted)', color: 'var(--foreground)' }}
                          onMouseEnter={(e) => e.currentTarget.style.background = 'var(--border)'}
                          onMouseLeave={(e) => e.currentTarget.style.background = 'var(--muted)'}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="text-right shrink-0 min-w-20">
                        <p className="text-sm font-bold" style={{ color: 'var(--foreground)' }}>
                          {formatRupiah(lineTotal(item))}
                        </p>
                      </div>

                      <button
                        onClick={() => removeFromCart(item)}
                        className="p-1.5 rounded-lg transition-colors shrink-0"
                        style={{ color: 'var(--muted-foreground)' }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background = 'var(--error-light)'
                          e.currentTarget.style.color = 'var(--error)'
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = 'transparent'
                          e.currentTarget.style.color = 'var(--muted-foreground)'
                        }}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <div
        className="flex flex-col shrink-0 rounded-2xl overflow-hidden"
        style={{
          width: '300px',
          background: 'var(--card)',
          border: '1px solid var(--border)',
        }}
      >
        <div
          className="px-5 py-4 shrink-0"
          style={{
            background: 'linear-gradient(135deg, #f97316, #f59e0b)',
          }}
        >
          <p className="text-sm text-white/80 mb-1">Total Belanja</p>
          <p className="text-3xl font-bold text-white tracking-tight">
            {formatRupiah(totalAmount)}
          </p>
          {cart.length > 0 && (
            <p className="text-xs text-white/70 mt-1">
              {cart.reduce((s, i) => s + i.quantity, 0)} item
            </p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          <div>
            <p className="text-xs font-semibold mb-2" style={{ color: 'var(--muted-foreground)' }}>
              METODE BAYAR
            </p>
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_METHODS.map(({ key, label, icon: Icon, color }) => {
                const isSelected = paymentMethod === key
                return (
                  <button
                    key={key}
                    onClick={() => handleSelectPaymentMethod(key)}
                    className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-all"
                    style={{
                      background: isSelected ? `${color}18` : 'var(--muted)',
                      border: `1.5px solid ${isSelected ? color : 'transparent'}`,
                      color: isSelected ? color : 'var(--muted-foreground)',
                    }}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {label}
                  </button>
                )
              })}
            </div>
          </div>

          {paymentMethod === 'CASH' && (
            <div className="space-y-3">
              <div>
                <p className="text-xs font-semibold mb-2" style={{ color: 'var(--muted-foreground)' }}>
                  UANG DITERIMA
                </p>
                <div
                  className="flex items-center gap-2 px-3 py-2.5 rounded-xl"
                  style={{
                    background: 'var(--muted)',
                    border: '1.5px solid var(--border)',
                  }}
                >
                  <span className="text-sm" style={{ color: 'var(--muted-foreground)' }}>Rp</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={paidAmount}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/\D/g, '')
                      setPaidAmount(raw ? formatNumber(raw) : '')
                    }}
                    className="flex-1 bg-transparent text-sm font-bold outline-none"
                    style={{ color: 'var(--foreground)' }}
                  />
                </div>
              </div>

              {totalAmount > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {quickPay(totalAmount).map(v => (
                    <button
                      key={v}
                      onClick={() => setPaidAmount(formatNumber(String(v)))}
                      className="text-xs px-2.5 py-1.5 rounded-lg font-medium transition-all"
                      style={{
                        background: paidAmountNum === v ? 'var(--primary)' : 'var(--muted)',
                        color: paidAmountNum === v ? '#fff' : 'var(--foreground)',
                        border: `1px solid ${paidAmountNum === v ? 'var(--primary)' : 'var(--border)'}`,
                      }}
                    >
                      {formatRupiah(v)}
                    </button>
                  ))}
                </div>
              )}

              {paidAmount && (
                <div
                  className="flex items-center justify-between px-3 py-2.5 rounded-xl"
                  style={{
                    background: change >= 0 ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
                    border: `1px solid ${change >= 0 ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)'}`,
                  }}
                >
                  <span className="text-sm font-medium" style={{
                    color: change >= 0 ? '#22c55e' : '#ef4444'
                  }}>
                    Kembalian
                  </span>
                  <span className="text-sm font-bold" style={{
                    color: change >= 0 ? '#22c55e' : '#ef4444'
                  }}>
                    {formatRupiah(Math.max(0, change))}
                  </span>
                </div>
              )}
            </div>
          )}

          {paymentMethod === 'DEBT' && (
            <div className="space-y-2 relative">
              <p className="text-xs font-semibold" style={{ color: 'var(--muted-foreground)' }}>
                NAMA PELANGGAN
              </p>
              <div
                className="flex items-center gap-2 px-3 py-2.5 rounded-xl"
                style={{
                  background: 'var(--muted)',
                  border: '1.5px solid var(--border)',
                }}
              >
                <input
                  type="text"
                  placeholder="Bu Sari, Pak Budi..."
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="flex-1 bg-transparent text-sm outline-none"
                  style={{ color: 'var(--foreground)' }}
                />
              </div>

              {customerSuggestions.length > 0 && (
                <div
                  className="absolute left-0 right-0 rounded-xl overflow-hidden z-10"
                  style={{
                    background: 'var(--card)',
                    border: '1px solid var(--border)',
                    boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
                    top: '100%',
                    marginTop: '4px',
                  }}
                >
                  {customerSuggestions.map((name) => (
                    <button
                      key={name}
                      onClick={() => {
                        setCustomerName(name)
                        setCustomerSuggestions([])
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm transition-colors"
                      style={{ color: 'var(--foreground)' }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'var(--muted)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              )}

              <div
                className="px-3 py-2 rounded-xl text-xs text-center"
                style={{
                  background: 'rgba(245,158,11,0.1)',
                  color: '#f59e0b',
                }}
              >
                {formatRupiah(totalAmount)} akan dicatat sebagai hutang
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-4 shrink-0" style={{ borderTop: '1px solid var(--border)' }}>
          {isMarginViolation && (
            <p className="text-xs text-center mb-2" style={{ color: 'var(--error)' }}>
              ⚠️ Ada produk dengan harga jual ≤ harga beli
            </p>
          )}
          {hasPriceChange && (
            <p className="text-xs text-center mb-2" style={{ color: 'var(--warning)' }}>
              Ada harga yang berubah. Periksa total, lalu bayar lagi.
            </p>
          )}
          <button
            onClick={handleCheckout}
            disabled={
              isCheckingOut ||
              cart.length === 0 ||
              isMarginViolation ||
              (paymentMethod === 'CASH' && paidAmountNum < totalAmount) ||
              (paymentMethod === 'DEBT' && !customerName.trim())
            }
            className="w-full py-3.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all"
            style={{
              background: cart.length === 0 || isMarginViolation
                ? 'var(--muted)'
                : 'linear-gradient(135deg, #f97316, #f59e0b)',
              color: cart.length === 0 || isMarginViolation ? 'var(--muted-foreground)' : '#fff',
              cursor: cart.length === 0 ? 'not-allowed' : 'pointer',
            }}
          >
            {isCheckingOut
              ? <Loader2 className="w-4 h-4 animate-spin" />
              : <CheckCircle2 className="w-4 h-4" />
            }
            {isCheckingOut ? 'Memproses...' : 'Bayar Sekarang'}
          </button>
        </div>
      </div>

      {receipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.6)' }}
          onClick={() => setReceipt(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl overflow-hidden"
            style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-6 py-5 text-center"
              style={{ background: 'linear-gradient(135deg, #f97316, #f59e0b)' }}
            >
              <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-2">
                <CheckCircle2 className="w-5 h-5 text-white" />
              </div>
              <p className="text-white font-bold text-lg">Transaksi Berhasil!</p>
              <p className="text-white/80 text-xs mt-1 font-mono">{receipt.invoiceNumber}</p>
            </div>

            <div className="px-6 py-4 space-y-3">
              <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--muted-foreground)' }}>
                <Clock className="w-3 h-3" />
                {format(new Date(receipt.createdAt), 'd MMM yyyy, HH:mm:ss', { locale: id })}
              </div>

              <div className="space-y-2">
                {receipt.items.map((item) => {
                  const { label, amount } = receiptLine(item)
                  return (
                    <div key={item.id} className="flex justify-between gap-3 text-sm">
                      <span style={{ color: 'var(--muted-foreground)' }}>{label}</span>
                      <span className="font-medium whitespace-nowrap" style={{ color: 'var(--foreground)' }}>
                        {amount}
                      </span>
                    </div>
                  )
                })}
              </div>

              <div style={{ borderTop: '1px dashed var(--border)', paddingTop: '12px' }} className="space-y-2">
                <div className="flex justify-between text-sm font-bold">
                  <span style={{ color: 'var(--foreground)' }}>Total</span>
                  <span style={{ color: 'var(--foreground)' }}>{formatRupiah(receipt.totalAmount)}</span>
                </div>

                {receipt.paymentMethod === 'CASH' && (
                  <>
                    <div className="flex justify-between text-sm">
                      <span style={{ color: 'var(--muted-foreground)' }}>Bayar (Tunai)</span>
                      <span style={{ color: 'var(--foreground)' }}>{formatRupiah(receipt.paidAmount)}</span>
                    </div>
                    <div className="flex justify-between text-sm font-bold">
                      <span style={{ color: '#22c55e' }}>Kembalian</span>
                      <span style={{ color: '#22c55e' }}>{formatRupiah(receipt.changeAmount)}</span>
                    </div>
                  </>
                )}

                {receipt.paymentMethod === 'DEBT' && (
                  <div className="flex justify-between text-sm">
                    <span style={{ color: '#f59e0b' }}>Hutang atas nama</span>
                    <span className="font-bold" style={{ color: '#f59e0b' }}>{receipt.customerName}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 pb-5">
              <button
                onClick={() => setReceipt(null)}
                className="w-full py-3 rounded-xl font-bold text-sm text-white transition-all"
                style={{ background: 'linear-gradient(135deg, #f97316, #f59e0b)' }}
              >
                <Receipt className="w-4 h-4 inline mr-2" />
                Transaksi Baru
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
