'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { AxiosError } from 'axios'
import { api, getErrorMessage } from '@/lib/api'
import { useAuthStore } from '@/lib/store'
import { formatRupiah, formatNumber, parseNumber } from '@/lib/format'
import { newUuid } from '@/lib/uuid'
import {
  addLine, applyCosts, applyPriceChanges, cartFingerprint, cartTotal, changeQuantity, isLineBelowCost, lineKey,
  lineLabel, lineTotal, removeLine, saleOptions, toSaleItems,
  type CartLine, type CartResult, type PriceChange, type SaleProduct,
} from '@/lib/cart'
import { CHECKOUT_TIMEOUT_MS, submitSale } from '@/lib/checkout'
import { loadPosSession, savePosSession, type PaymentMethod } from '@/lib/pos-session'
import { receiptLine, type ReceiptItem } from '@/lib/receipt'
import type { TransactionDto, UserDto } from '@waregos/types'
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
  cancelled: boolean
}

const PAYMENT_METHODS: {
  key: PaymentMethod
  label: string
  icon: typeof Banknote
  color: string
}[] = [
  { key: 'CASH', label: 'Tunai', icon: Banknote, color: '#22c55e' },
  { key: 'DEBT', label: 'Hutang', icon: CreditCard, color: '#f59e0b' },
]

// Modal diambil beberapa sekaligus, supaya keranjang besar tidak membanjiri API
const COST_BATCH = 5

const fetchCosts = async (productIds: string[]): Promise<Map<string, number | null>> => {
  const costs = new Map<string, number | null>()
  for (let i = 0; i < productIds.length; i += COST_BATCH) {
    await Promise.all(productIds.slice(i, i + COST_BATCH).map(async (productId) => {
      const res = await api.get(`/products/${productId}`)
      costs.set(productId, res.data.data.buyPrice)
    }))
  }
  return costs
}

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
  } catch (err) {
    // Hanya 404 yang berarti produknya tidak ada
    if (err instanceof AxiosError && err.response?.status === 404) return []
    throw err
  }
}

// Keranjang disimpan per pengguna, jadi layar kasir menunggu penggunanya diketahui
export default function PosPage() {
  const user = useAuthStore((s) => s.user)
  return user && <PosScreen key={user.id} user={user} />
}

function PosScreen({ user }: { user: UserDto }) {
  const [saved] = useState(() => loadPosSession(user.id))
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<Product[]>([])
  const [searching, setSearching] = useState(false)
  // Pencarian tanpa hasil: kata kuncinya, dan error kalau gagal (null = memang tidak ada)
  const [emptySearch, setEmptySearch] = useState<{ query: string; error: string | null } | null>(null)
  const [cart, setCart] = useState<CartLine[]>(saved?.cart ?? [])
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(saved?.paymentMethod ?? 'CASH')
  const [paidAmount, setPaidAmount] = useState(saved?.paidAmount ?? '')
  const [customerName, setCustomerName] = useState(saved?.customerName ?? '')
  const [customerSuggestions, setCustomerSuggestions] = useState<string[]>([])
  const [isCheckingOut, setIsCheckingOut] = useState(false)
  // Pembayaran sudah dikirim tapi belum pasti tersimpan: keranjang dikunci, hanya bisa diulang
  const [uncertain, setUncertain] = useState(saved?.uncertain ?? false)
  // Produk di keranjang admin yang dipulihkan tanpa modal. Cek margin hanya ada di web,
  // jadi admin belum bisa bayar sampai modalnya diambil ulang.
  const [missingCosts, setMissingCosts] = useState(() =>
    user.role === 'ADMIN' ? [...new Set(saved?.cart.map(l => l.productId))] : []
  )
  const [costError, setCostError] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [lastSaved, setLastSaved] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const searchTimer = useRef<NodeJS.Timeout | null>(null)
  const customerTimer = useRef<NodeJS.Timeout | null>(null)

  // Hanya jawaban untuk pencarian terakhir yang ditampilkan
  const searchSeq = useRef(0)

  const checkoutKeyRef = useRef(saved?.attempt ?? null)

  const totalAmount = cartTotal(cart)
  const paidAmountNum = Number(parseNumber(paidAmount))
  const change = paidAmountNum - totalAmount
  const isMarginViolation = cart.some(isLineBelowCost)
  const hasPriceChange = cart.some(i => i.previousPrice !== undefined)
  const locked = isCheckingOut || uncertain
  const waitingForCosts = missingCosts.length > 0 && !uncertain

  // Disembunyikan begitu kata kuncinya berubah
  const searchNotice = emptySearch?.query === searchQuery ? emptySearch : null

  const searchOptions = searchResults.flatMap(p =>
    saleOptions(p, p.scannedPackageId).map(option => ({
      option,
      categoryName: p.categoryName,
      outOfStock: p.stock < option.qtyPerPackage,
    }))
  )

  const saveSession = useCallback((isUncertain: boolean) => {
    savePosSession(user.id, {
      cart, paymentMethod, paidAmount, customerName,
      attempt: checkoutKeyRef.current,
      uncertain: isUncertain,
    })
  }, [user.id, cart, paymentMethod, paidAmount, customerName])

  // Selama request berjalan hasilnya juga belum pasti: halaman bisa dimuat ulang di tengahnya
  useEffect(() => saveSession(locked), [saveSession, locked])

  useEffect(() => {
    if (!waitingForCosts || costError) return
    let stale = false
    const load = async () => {
      try {
        const costs = await fetchCosts(missingCosts)
        if (stale) return
        setCart(prev => applyCosts(prev, costs))
        setMissingCosts([])
      } catch (err) {
        if (!stale) setCostError(getErrorMessage(err))
      }
    }
    load()
    return () => { stale = true }
  }, [waitingForCosts, missingCosts, costError])

  const searchProducts = useCallback(async (q: string) => {
    const seq = ++searchSeq.current
    setEmptySearch(null)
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
      if (seq !== searchSeq.current) return
      setSearchResults(found)
      if (found.length === 0) setEmptySearch({ query: q, error: null })
    } catch (err) {
      if (seq !== searchSeq.current) return
      setSearchResults([])
      setEmptySearch({ query: q, error: getErrorMessage(err) })
    } finally {
      if (seq === searchSeq.current) setSearching(false)
    }
  }, [])

  useEffect(() => {
    // Jawaban untuk kata kunci sebelumnya dibuang sejak kata kuncinya berubah, tidak menunggu jeda
    searchSeq.current++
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

  // Keranjang kosong = transaksi baru. Kunci lama tidak boleh terpakai untuk pembeli berikutnya
  // yang kebetulan membeli barang yang sama.
  const replaceCart = (next: CartLine[]) => {
    setCart(next)
    if (next.length > 0) return
    checkoutKeyRef.current = null
    setMissingCosts([])
    setCostError(null)
  }

  // Batas yang sama ditegakkan API; di sini supaya kasir tahu sebelum membayar
  const applyResult = (result: CartResult, line: CartLine): boolean => {
    // Perubahan di tengah pembayaran akan hilang, dan setelah hasil yang belum pasti
    // akan menjadi transaksi kedua
    if (locked) return false
    replaceCart(result.cart)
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
    if (locked) return
    replaceCart(removeLine(cart, lineKey(line)))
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

  const canPay = (): boolean => {
    if (cart.length === 0 || waitingForCosts) return false
    if (isMarginViolation) { toast.error('Ada produk dengan harga jual ≤ harga beli'); return false }
    if (paymentMethod === 'CASH' && paidAmountNum < totalAmount) {
      toast.error('Uang bayar kurang dari total')
      return false
    }
    if (paymentMethod === 'DEBT' && !customerName.trim()) {
      toast.error('Nama pelanggan wajib diisi untuk transaksi hutang')
      return false
    }
    return true
  }

  const handleCheckout = async () => {
    // Kiriman ulang sudah lolos pemeriksaan saat pertama dibayar
    if (!uncertain && !canPay()) return

    const fingerprint = JSON.stringify([
      paymentMethod,
      customerName.trim(),
      cartFingerprint(cart),
    ])
    let attempt = checkoutKeyRef.current
    if (!attempt || (!uncertain && attempt.fingerprint !== fingerprint)) {
      attempt = { key: newUuid(), fingerprint }
      checkoutKeyRef.current = attempt
    }
    const payload = {
      items: toSaleItems(cart),
      paymentMethod,
      paidAmount: paymentMethod === 'CASH' ? paidAmountNum : 0,
      customerName: paymentMethod === 'DEBT' ? customerName.trim() : undefined,
      idempotencyKey: attempt.key,
    }

    setIsCheckingOut(true)
    // Ditulis sebelum dikirim, tanpa menunggu render
    saveSession(true)
    const outcome = await submitSale(async () => {
      const res = await api.post('/transactions', payload, { timeout: CHECKOUT_TIMEOUT_MS })
      return res.data.data as TransactionDto
    }, uncertain)
    setIsCheckingOut(false)
    setUncertain(outcome.kind === 'UNCERTAIN')

    if (outcome.kind === 'SAVED') {
      const trx = outcome.sale
      const cancelled = trx.status === 'CANCELLED'
      setReceipt({
        invoiceNumber: trx.invoiceNumber,
        items: trx.items,
        totalAmount: trx.totalAmount,
        paidAmount: trx.paidAmount,
        changeAmount: trx.changeAmount,
        paymentMethod: trx.paymentMethod,
        customerName: paymentMethod === 'DEBT' ? customerName : undefined,
        createdAt: trx.createdAt,
        cancelled,
      })
      if (!cancelled) setLastSaved(format(new Date(), 'HH:mm:ss'))
      replaceCart([])
      setPaidAmount('')
      setCustomerName('')
      setPaymentMethod('CASH')
      return
    }

    // Harga berubah: perbarui dan tandai barisnya. Kasir yang menekan bayar lagi.
    const changes = outcome.kind === 'REJECTED' ? priceChangesFrom(outcome.error) : null
    if (changes) setCart(prev => applyPriceChanges(prev, changes))
    const tooMany = outcome.error instanceof AxiosError && outcome.error.response?.status === 429
    toast.error(
      outcome.kind === 'UNCERTAIN' && tooMany
        ? 'Server sedang sibuk. Tunggu sebentar, lalu tekan Coba lagi.'
        : getErrorMessage(outcome.error)
    )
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
              disabled={uncertain}
              className="flex-1 bg-transparent text-sm outline-none disabled:opacity-60"
              style={{ color: 'var(--foreground)' }}
              autoFocus
            />
            {searchQuery && (
              <button onClick={() => { setSearchQuery(''); setSearchResults([]) }}>
                <X className="w-4 h-4" style={{ color: 'var(--muted-foreground)' }} />
              </button>
            )}
          </div>

          {searchNotice && (
            <div
              role="status"
              className="absolute top-full left-0 right-0 mt-1 rounded-xl z-20 flex items-center justify-between gap-3 px-4 py-3 text-sm"
              style={{
                background: 'var(--card)',
                border: '1px solid var(--border)',
                boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
                color: searchNotice.error ? 'var(--error)' : 'var(--muted-foreground)',
              }}
            >
              <span>{searchNotice.error ?? 'Produk tidak ditemukan'}</span>
              {searchNotice.error && (
                <button
                  onClick={() => searchProducts(searchQuery)}
                  className="shrink-0 px-3 py-1.5 rounded-lg font-semibold"
                  style={{ background: 'var(--muted)', color: 'var(--foreground)' }}
                >
                  Coba lagi
                </button>
              )}
            </div>
          )}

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
                onClick={() => replaceCart([])}
                disabled={locked}
                className="flex items-center gap-1 text-xs px-2 py-1 rounded-lg transition-colors disabled:opacity-40"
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
                          disabled={locked}
                          className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors disabled:opacity-40"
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
                          disabled={locked}
                          className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors disabled:opacity-40"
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
                        disabled={locked}
                        className="p-1.5 rounded-lg transition-colors shrink-0 disabled:opacity-40"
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
                    disabled={locked}
                    className="disabled:opacity-60 flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-all"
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
                    disabled={locked}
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
                      disabled={locked}
                      className="disabled:opacity-60 text-xs px-2.5 py-1.5 rounded-lg font-medium transition-all"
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
                  disabled={locked}
                  className="flex-1 bg-transparent text-sm outline-none"
                  style={{ color: 'var(--foreground)' }}
                />
              </div>

              {!locked && customerSuggestions.length > 0 && (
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
          {uncertain && (
            <p
              role="alert"
              className="text-sm font-semibold text-center mb-3 px-3 py-2.5 rounded-xl"
              style={{ background: 'var(--error-light)', color: 'var(--error)' }}
            >
              Belum pasti tersimpan. Jangan input ulang, tekan Coba lagi.
            </p>
          )}
          {waitingForCosts && !costError && (
            <p className="text-xs text-center mb-2" style={{ color: 'var(--muted-foreground)' }}>
              Memeriksa harga modal...
            </p>
          )}
          {waitingForCosts && costError && (
            <div role="alert" className="text-xs text-center mb-2" style={{ color: 'var(--error)' }}>
              <p>Harga modal belum bisa diperiksa, jadi belum bisa bayar. {costError}</p>
              <button onClick={() => setCostError(null)} className="mt-1 px-3 py-1.5 font-semibold underline">
                Coba lagi
              </button>
            </div>
          )}
          {hasPriceChange && !uncertain && (
            <p className="text-xs text-center mb-2" style={{ color: 'var(--warning)' }}>
              Ada harga yang berubah. Periksa total, lalu bayar lagi.
            </p>
          )}
          <button
            onClick={handleCheckout}
            disabled={
              isCheckingOut ||
              (!uncertain && (
                cart.length === 0 ||
                isMarginViolation ||
                waitingForCosts ||
                (paymentMethod === 'CASH' && paidAmountNum < totalAmount) ||
                (paymentMethod === 'DEBT' && !customerName.trim())
              ))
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
            {isCheckingOut ? 'Memproses...' : uncertain ? 'Coba lagi' : 'Bayar Sekarang'}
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
              style={{ background: receipt.cancelled ? '#b91c1c' : 'linear-gradient(135deg, #f97316, #f59e0b)' }}
            >
              <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-2">
                {receipt.cancelled
                  ? <AlertCircle className="w-5 h-5 text-white" />
                  : <CheckCircle2 className="w-5 h-5 text-white" />}
              </div>
              <p className="text-white font-bold text-lg">
                {receipt.cancelled ? 'Nota ini sudah dibatalkan' : 'Transaksi Berhasil!'}
              </p>
              <p className="text-white/80 text-xs mt-1 font-mono">{receipt.invoiceNumber}</p>
            </div>

            <div className="px-6 py-4 space-y-3">
              {receipt.cancelled && (
                <p className="text-sm" style={{ color: 'var(--foreground)' }}>
                  Penjualan ini sempat tersimpan, lalu dibatalkan admin, jadi tidak dihitung.
                  Kalau barangnya tetap dibeli, input lagi sebagai transaksi baru.
                </p>
              )}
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
