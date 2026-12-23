// Pendapatan dan profit satu baris penjualan (ADR 0009, keputusan 6).
// Dihitung dari subtotal, bukan sellPrice × quantity: di baris kemasan sellPrice adalah
// harga per kemasan, sedangkan quantity dan buyPrice selalu per satuan dasar.

export type Money = number | { toString(): string }

type SaleLine = {
  subtotal: Money
  buyPrice: Money
  quantity: number
}

// Dihitung dalam sen supaya tidak membawa sisa pembulatan float
export const toSen = (value: Money) => Math.round(Number(value) * 100)

export function lineRevenue(line: Pick<SaleLine, 'subtotal'>): number {
  return toSen(line.subtotal) / 100
}

export function lineProfit(line: SaleLine): number {
  return (toSen(line.subtotal) - toSen(line.buyPrice) * line.quantity) / 100
}
