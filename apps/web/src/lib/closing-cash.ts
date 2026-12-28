export interface ClosingCash {
  byPaymentMethod: { CASH: { total: number } }
  // Kosong kalau API yang berjalan belum mengirim field ini
  debtPayments?: { count: number; total: number }
}

// Rincian "Kas tunai dari sistem" di Closing
export function cashRows(data: ClosingCash): { label: string; total: number }[] {
  const rows = [{ label: 'Penjualan tunai', total: data.byPaymentMethod.CASH.total }]
  if (data.debtPayments) rows.push({ label: 'Bayar hutang', total: data.debtPayments.total })
  return rows
}
