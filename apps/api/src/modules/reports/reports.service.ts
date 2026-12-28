import { PrismaClient, Prisma } from '@prisma/client'
import {
  startOfDay,
  endOfDay,
  startOfMonth,
  endOfMonth,
  shopDateString,
} from '@waregos/utils'
import { logger } from '../../shared/logger'
import { lineProfit, lineRevenue } from '../../shared/line-totals'
import {
  TransactionForReport,
  TransactionItemForAggregation
} from '../../shared/prisma-types'

export class ReportsService {
  constructor(private readonly prisma: PrismaClient) {}

  async getDailySummary(date: Date) {
    const from = startOfDay(date)
    const to = endOfDay(date)

    logger.debug(`Fetching daily summary for ${date.toISOString().slice(0, 10)}`, 'ReportsService')

    const transactions = await this.prisma.transaction.findMany({
      where: { createdAt: { gte: from, lte: to }, status: 'COMPLETED' },
      include: { items: true },
    })

    const cancelled = await this.prisma.transaction.count({
      where: { createdAt: { gte: from, lte: to }, status: 'CANCELLED' },
    })

    return this.calculateSummary(transactions, cancelled, date)
  }

  async getClosing(date: Date) {
    const from = startOfDay(date)
    const to = endOfDay(date)

    const transactions = await this.prisma.transaction.findMany({
      where: { createdAt: { gte: from, lte: to }, status: 'COMPLETED' },
      include: { items: true },
    })

    const cancelled = await this.prisma.transaction.count({
      where: { createdAt: { gte: from, lte: to }, status: 'CANCELLED' },
    })

    const byMethod = this.groupByPaymentMethod(transactions)
    const { totalRevenue, totalProfit, totalItems } = this.calculateTotals(transactions)

    const lastTransaction = await this.prisma.transaction.findFirst({
      where: { createdAt: { gte: from, lte: to }, status: 'COMPLETED' },
      orderBy: { createdAt: 'desc' },
      select: { invoiceNumber: true, createdAt: true, totalAmount: true },
    })

    // Semua pembayaran hutang dianggap tunai sampai ada kolom metode (ADR 0010).
    // Tidak masuk omzet: penjualannya sudah dihitung saat nota hutang dibuat.
    const payments = await this.prisma.debtTransaction.aggregate({
      where: { createdAt: { gte: from, lte: to }, type: 'PAYMENT' },
      _count: true,
      _sum: { amount: true },
    })
    const debtPayments = { count: payments._count, total: Number(payments._sum.amount ?? 0) }

    return {
      date: shopDateString(date),
      totalTransactions: transactions.length,
      cancelledTransactions: cancelled,
      totalRevenue,
      totalProfit,
      totalItems,
      expectedCash: byMethod.CASH.total + debtPayments.total,
      debtPayments,
      byPaymentMethod: byMethod,
      lastTransaction: lastTransaction ? {
        invoiceNumber: lastTransaction.invoiceNumber,
        createdAt: lastTransaction.createdAt.toISOString(),
        totalAmount: Number(lastTransaction.totalAmount),
      } : null,
    }
  }

  async getMonthly(year: number, month: number) {
    const target = new Date(Date.UTC(year, month - 1, 15))
    const from = startOfMonth(target)
    const to = endOfMonth(target)

    const transactions = await this.prisma.transaction.findMany({
      where: { createdAt: { gte: from, lte: to }, status: 'COMPLETED' },
      include: { items: true },
    })

    const byDate = this.groupByDate(transactions)
    const { totalRevenue, totalProfit } = this.calculateTotals(transactions)

    return {
      year,
      month,
      totalTransactions: transactions.length,
      totalRevenue,
      totalProfit,
      daily: Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date)),
    }
  }

  async getTopProducts(limit: number, dateFrom?: string, dateTo?: string) {
    // Buat filter transaksi terpisah agar tipe aman
    const transactionWhere: Prisma.TransactionWhereInput = {
      status: 'COMPLETED',
    }

    if (dateFrom || dateTo) {
      transactionWhere.createdAt = {
        ...(dateFrom && { gte: startOfDay(new Date(dateFrom)) }),
        ...(dateTo && { lte: endOfDay(new Date(dateTo)) }),
      }
    }

    const where: Prisma.TransactionItemWhereInput = {
      transaction: transactionWhere,
    }

    const items = await this.prisma.transactionItem.findMany({
      where,
      include: {
        product: { select: { name: true, unit: { select: { symbol: true } } } },
      },
    })

    return this.aggregateByProduct(items, limit)
  }

  async getStockMovements(productId?: string, limit = 50) {
    const movements = await this.prisma.stockMovement.findMany({
      where: productId ? { productId } : {},
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        product: { select: { name: true } },
        user: { select: { name: true } },
      },
    })

    return movements.map(m => ({
      id: m.id,
      productId: m.productId,
      productName: m.product.name,
      type: m.type,
      quantity: m.quantity,
      stockBefore: m.stockBefore,
      stockAfter: m.stockAfter,
      userId: m.userId,
      userName: m.user.name,
      notes: m.notes,
      reason: m.reason,
      unitCost: m.unitCost !== null ? Number(m.unitCost) : null,
      createdAt: m.createdAt.toISOString(),
    }))
  }

  private calculateSummary(transactions: TransactionForReport[], cancelled: number, date: Date) {
    const { totalRevenue, totalProfit, totalItems } = this.calculateTotals(transactions)
    return {
      date: shopDateString(date),
      totalTransactions: transactions.length,
      cancelledTransactions: cancelled,
      totalRevenue,
      totalProfit,
      totalItemsSold: totalItems,
    }
  }

  private calculateTotals(transactions: TransactionForReport[]) {
    let totalRevenue = 0
    let totalProfit = 0
    let totalItems = 0

    for (const t of transactions) {
      totalRevenue += Number(t.totalAmount)
      totalItems += t.items.reduce((s, i) => s + i.quantity, 0)
      totalProfit += t.items.reduce((s, i) => s + lineProfit(i), 0)
    }

    return { totalRevenue, totalProfit, totalItems }
  }

  private groupByPaymentMethod(transactions: TransactionForReport[]) {
    const byMethod: Record<string, { count: number; total: number }> = {
      CASH: { count: 0, total: 0 },
      TRANSFER: { count: 0, total: 0 },
      QRIS: { count: 0, total: 0 },
      DEBT: { count: 0, total: 0 },
    }

    for (const t of transactions) {
      const method = t.paymentMethod as string
      if (byMethod[method]) {
        byMethod[method].count += 1
        byMethod[method].total += Number(t.totalAmount)
      }
    }

    return byMethod
  }

  private groupByDate(transactions: TransactionForReport[]) {
    const byDate: Record<string, {
      date: string
      totalTransactions: number
      totalRevenue: number
      totalProfit: number
      totalItemsSold: number
    }> = {}

    for (const t of transactions) {
      const d = shopDateString(t.createdAt)
      if (!byDate[d]) {
        byDate[d] = {
          date: d,
          totalTransactions: 0,
          totalRevenue: 0,
          totalProfit: 0,
          totalItemsSold: 0,
        }
      }
      byDate[d].totalTransactions += 1
      byDate[d].totalRevenue += Number(t.totalAmount)
      byDate[d].totalItemsSold += t.items.reduce((s, i) => s + i.quantity, 0)
      byDate[d].totalProfit += t.items.reduce((s, i) => s + lineProfit(i), 0)
    }

    return byDate
  }

  private aggregateByProduct(
    items: TransactionItemForAggregation[],
    limit: number
  ) {
    const byProduct: Record<string, {
      productId: string
      productName: string
      unit: string
      totalQuantity: number
      totalRevenue: number
      totalProfit: number
    }> = {}

    for (const item of items) {
      const pid = item.productId
      if (!byProduct[pid]) {
        byProduct[pid] = {
          productId: pid,
          productName: item.product.name,
          unit: item.product.unit.symbol,
          totalQuantity: 0,
          totalRevenue: 0,
          totalProfit: 0,
        }
      }
      byProduct[pid].totalQuantity += item.quantity
      byProduct[pid].totalRevenue += lineRevenue(item)
      byProduct[pid].totalProfit += lineProfit(item)
    }

    return Object.values(byProduct)
      .sort((a, b) => b.totalQuantity - a.totalQuantity)
      .slice(0, limit)
  }
}