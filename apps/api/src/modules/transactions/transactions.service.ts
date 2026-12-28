import { PrismaClient, Prisma, StockMovementType } from '@prisma/client';
import { CreateTransactionInput, TransactionQueryInput } from './transactions.schema';
import { generateInvoiceNumber, startOfDay, endOfDay } from '@waregos/utils';
import { TransactionWithRelations } from '../../shared/prisma-types';
import { packageLabel } from '../../shared/barcode';
import { toSen } from '../../shared/line-totals';
// ⚠️ Sesuaikan path import di bawah dengan lokasi asli helper-nya.
// Keduanya dipakai oleh cancel() untuk menangani pembatalan transaksi hutang.
import { lockCustomer, getCustomerBalance } from '../../shared/debt-ledger';

const trxInclude = {
  user: { select: { name: true } },
  items: { include: { product: { select: { name: true } } } },
} satisfies Prisma.TransactionInclude;

// Default Prisma hanya 5 detik. Dengan database di cloud, keranjang besar bisa melewatinya.
const TX_OPTIONS = { maxWait: 5000, timeout: 20000 };

const byProductId = (a: { productId: string }, b: { productId: string }) =>
  a.productId.localeCompare(b.productId);

export interface PriceChange {
  productId: string;
  packageId: string | null;
  newPrice: number;
}

export class PriceChangedError extends Error {
  constructor(readonly changes: PriceChange[]) {
    super('Harga jual sudah berubah. Periksa harga terbaru, lalu konfirmasi lagi.');
    this.name = 'PriceChangedError';
  }
}

export class TransactionsService {
  constructor(private readonly prisma: PrismaClient) {}

  // ─── CREATE TRANSACTION ─────────────────────────────────────
  async create(input: CreateTransactionInput, userId: string, role: string) {
    // 0. Idempotency: kunci yang sama = kembalikan transaksi yang sudah ada
    if (input.idempotencyKey) {
      const existing = await this.findByIdempotencyKey(input.idempotencyKey, role);
      if (existing) return { trx: existing, replayed: true };
    }

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        // 1. Ambil produk dan kemasan. Satu baris = pasangan (produk, kemasan).
        const lineKeys = input.items.map((i) => `${i.productId}|${i.packageId ?? ''}`);
        if (new Set(lineKeys).size !== lineKeys.length) {
          throw new Error(
            'Produk dengan kemasan yang sama tidak boleh muncul dua kali dalam satu transaksi'
          );
        }
        const productIds = [...new Set(input.items.map((i) => i.productId))].sort((a, b) =>
          a.localeCompare(b)
        );
        const products = await tx.product.findMany({
          where: { id: { in: productIds }, isActive: true },
          include: { unit: { select: { symbol: true } } },
        });
        if (products.length !== productIds.length) {
          throw new Error('Satu atau lebih produk tidak ditemukan');
        }
        const productMap = new Map(products.map((p) => [p.id, p] as const));

        const packageIds = input.items.flatMap((i) => (i.packageId ? [i.packageId] : []));
        const packages =
          packageIds.length > 0
            ? await tx.productPackage.findMany({ where: { id: { in: packageIds }, isActive: true } })
            : [];
        const packageMap = new Map(packages.map((p) => [p.id, p] as const));

        // 2. Harga dan isi kemasan dari database, dihitung dalam sen
        const changes: PriceChange[] = [];
        const lines = input.items.map((item) => {
          const product = productMap.get(item.productId)!;
          const pkg = item.packageId ? packageMap.get(item.packageId) : null;
          if (pkg === undefined || (pkg && pkg.productId !== product.id)) {
            throw new Error(`Kemasan ${product.name} tidak ditemukan`);
          }
          if (pkg && (!pkg.canSell || pkg.sellPrice === null)) {
            throw new Error(
              `Kemasan ${packageLabel(product.name, pkg.name, pkg.qtyPerPackage)} tidak bisa dijual`
            );
          }

          const priceSen = toSen(pkg ? pkg.sellPrice! : product.sellPrice);
          if (item.sellPrice !== undefined && toSen(item.sellPrice) !== priceSen) {
            changes.push({
              productId: product.id,
              packageId: pkg?.id ?? null,
              newPrice: priceSen / 100,
            });
          }
          return {
            product,
            pkg,
            soldQuantity: item.quantity,
            baseQuantity: item.quantity * (pkg?.qtyPerPackage ?? 1),
            priceSen,
            subtotalSen: priceSen * item.quantity,
          };
        });
        if (changes.length > 0) throw new PriceChangedError(changes);

        // 3. Validasi awal stok per produk (pesan ramah). Penjaga sebenarnya ada di langkah 6.
        const neededByProduct = new Map<string, number>();
        for (const { product, baseQuantity } of lines) {
          neededByProduct.set(product.id, (neededByProduct.get(product.id) ?? 0) + baseQuantity);
        }
        for (const [productId, needed] of neededByProduct) {
          const product = productMap.get(productId)!;
          if (product.stock < needed) {
            const unit = product.unit.symbol;
            throw new Error(
              `Stok ${product.name} tidak cukup: butuh ${needed} ${unit}, stok ${product.stock} ${unit}`
            );
          }
          if (product.buyPrice === null) {
            throw new Error(
              `${product.name} belum punya harga beli. Lengkapi dulu di halaman Produk atau catat pembelian sebelum dijual.`
            );
          }
        }

        // 4. Hitung total & validasi pembayaran
        const totalSen = lines.reduce((sum, l) => sum + l.subtotalSen, 0);
        const totalAmount = totalSen / 100;
        const customerName = input.customerName?.trim();
        const isCash = input.paymentMethod === 'CASH';

        if (isCash && toSen(input.paidAmount) < totalSen) {
          throw new Error(`Uang bayar kurang. Total: ${totalAmount}, Bayar: ${input.paidAmount}`);
        }
        if (input.paymentMethod === 'DEBT' && !customerName) {
          throw new Error('Nama pelanggan wajib diisi untuk transaksi hutang');
        }

        // Tunai: sesuai input. Hutang: belum dibayar.
        const paidAmount = isCash ? input.paidAmount : 0;
        const changeAmount = isCash ? (toSen(input.paidAmount) - totalSen) / 100 : 0;

        // 5. Buat transaksi
        const trx = await tx.transaction.create({
          data: {
            invoiceNumber: generateInvoiceNumber('TRX'),
            idempotencyKey: input.idempotencyKey,
            userId,
            paymentMethod: input.paymentMethod,
            totalAmount,
            paidAmount,
            changeAmount,
            notes: input.notes,
            items: {
              create: lines.map((line) => ({
                productId: line.product.id,
                quantity: line.baseQuantity,
                buyPrice: line.product.buyPrice!, // aman: sudah divalidasi non-null di langkah 3
                sellPrice: line.priceSen / 100,
                subtotal: line.subtotalSen / 100,
                ...(line.pkg && {
                  packageId: line.pkg.id,
                  packageName: line.pkg.name,
                  qtyPerPackage: line.pkg.qtyPerPackage,
                  packageQuantity: line.soldQuantity,
                }),
              })),
            },
          },
          include: trxInclude,
        });

        // 6. Kurangi stok secara atomik, satu UPDATE per produk, urut productId
        const soldAt = new Date();
        for (const productId of productIds) {
          const needed = neededByProduct.get(productId)!;
          const res = await tx.product.updateMany({
            where: { id: productId, stock: { gte: needed } },
            data: { stock: { decrement: needed }, lastSoldAt: soldAt },
          });
          if (res.count !== 1) {
            const name = productMap.get(productId)!.name;
            throw new Error(
              `Stok ${name} tidak cukup. Mungkin baru saja terjual di perangkat lain, coba muat ulang.`
            );
          }
        }

        // Baca stok akhir sekali (baris sudah terkunci oleh transaksi ini)
        const after = await tx.product.findMany({
          where: { id: { in: productIds } },
          select: { id: true, stock: true },
        });
        const runningStock = new Map(
          after.map((p) => [p.id, p.stock + neededByProduct.get(p.id)!] as const)
        );

        // Satu baris per baris jual; baris dari produk yang sama saling bersambung
        await tx.stockMovement.createMany({
          data: lines.map((line) => {
            const stockBefore = runningStock.get(line.product.id)!;
            const stockAfter = stockBefore - line.baseQuantity;
            runningStock.set(line.product.id, stockAfter);
            return {
              productId: line.product.id,
              type: StockMovementType.SALE_OUT,
              quantity: line.baseQuantity,
              stockBefore,
              stockAfter,
              transactionId: trx.id,
              userId,
            };
          }),
        });

        // 7. Catat hutang. Halaman hutang menampilkan price × quantity, jadi keduanya per kemasan.
        if (input.paymentMethod === 'DEBT' && customerName) {
          await tx.debtTransaction.create({
            data: {
              customerName,
              transactionId: trx.id,
              type: 'DEBT',
              amount: totalAmount,
              items: lines.map(({ product, pkg, soldQuantity, priceSen }) => ({
                name: pkg ? packageLabel(product.name, pkg.name, pkg.qtyPerPackage) : product.name,
                quantity: soldQuantity,
                price: priceSen / 100,
              })) as Prisma.InputJsonValue,
              notes: input.notes ?? 'Hutang via POS',
              createdBy: userId,
            },
          });
        }

        return trx;
      }, TX_OPTIONS);

      return { trx: this.formatTransaction(created, role), replayed: false };
    } catch (err) {
      // Dua request berkunci sama datang bersamaan: yang kalah kena unique violation
      if (
        input.idempotencyKey &&
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        const existing = await this.findByIdempotencyKey(input.idempotencyKey, role);
        if (existing) return { trx: existing, replayed: true };
      }
      throw err;
    }
  }

  private async findByIdempotencyKey(key: string, role: string) {
    const trx = await this.prisma.transaction.findUnique({
      where: { idempotencyKey: key },
      include: trxInclude,
    });
    return trx ? this.formatTransaction(trx, role) : null;
  }

  // ─── FIND ALL TRANSACTIONS ─────────────────────────────────
  async findAll(query: TransactionQueryInput, role: string) {
    const page = Math.max(1, parseInt(query.page ?? '1'));
    const limit = Math.min(100, Math.max(1, parseInt(query.limit ?? '20')));
    const skip = (page - 1) * limit;

    const where: Prisma.TransactionWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.dateFrom || query.dateTo) {
      where.createdAt = {};
      if (query.dateFrom) where.createdAt.gte = startOfDay(new Date(query.dateFrom));
      if (query.dateTo) where.createdAt.lte = endOfDay(new Date(query.dateTo));
    }

    const [data, total] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: trxInclude,
      }),
      this.prisma.transaction.count({ where }),
    ]);

    return {
      data: data.map((trx) => this.formatTransaction(trx, role)),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  // ─── FIND TRANSACTION BY ID ────────────────────────────────
  async findById(id: string, role: string) {
    const trx = await this.prisma.transaction.findUnique({
      where: { id },
      include: trxInclude,
    });
    if (!trx) return null;
    return this.formatTransaction(trx, role);
  }

  // ─── CANCEL TRANSACTION ─────────────────────────────────────
  async cancel(id: string, userId: string): Promise<{ invoiceNumber: string }> {
    return this.prisma.$transaction(async (tx) => {
      // Compare-and-set: hanya satu pembatalan yang bisa menang
      const res = await tx.transaction.updateMany({
        where: { id, status: 'COMPLETED' },
        data: { status: 'CANCELLED' },
      });
      if (res.count !== 1) {
        const exists = await tx.transaction.findUnique({ where: { id }, select: { id: true } });
        throw new Error(exists ? 'Transaksi tidak bisa dibatalkan' : 'Transaksi tidak ditemukan');
      }

      const { invoiceNumber } = await tx.transaction.findUniqueOrThrow({
        where: { id },
        select: { invoiceNumber: true },
      });

      // Transaksi hutang: tambahkan entri pembalik (catatan lama tidak dihapus)
      const debt = await tx.debtTransaction.findFirst({
        where: { transactionId: id, type: 'DEBT' },
      });
      if (debt) {
        await lockCustomer(tx, debt.customerName);
        const balance = await getCustomerBalance(tx, debt.customerName);

        // Kalau pelanggan sudah membayar sebagian, membatalkan akan membuat saldo negatif
        // (toko berutang ke pelanggan). Itu butuh keputusan manusia, jadi ditolak.
        if (Math.round(balance * 100) < Math.round(Number(debt.amount) * 100)) {
          throw new Error(
            `Transaksi ini tidak bisa dibatalkan karena ${debt.customerName} sudah membayar sebagian hutangnya. Hubungi admin untuk koreksi manual.`
          );
        }

        await tx.debtTransaction.create({
          data: {
            customerName: debt.customerName,
            transactionId: id,
            type: 'CANCEL',
            amount: debt.amount,
            notes: `Pembatalan transaksi ${invoiceNumber}`,
            createdBy: userId,
          },
        });
      }

      // Kembalikan stok secara atomik
      const items = (await tx.transactionItem.findMany({ where: { transactionId: id } })).sort(byProductId);

      const movements: Prisma.StockMovementCreateManyInput[] = [];
      for (const item of items) {
        const updated = await tx.product.update({
          where: { id: item.productId },
          data: { stock: { increment: item.quantity } },
          select: { stock: true },
        });
        movements.push({
          productId: item.productId,
          type: StockMovementType.RETURN_IN,
          quantity: item.quantity,
          stockBefore: updated.stock - item.quantity,
          stockAfter: updated.stock,
          transactionId: id,
          userId,
        });
      }
      await tx.stockMovement.createMany({ data: movements });

      return { invoiceNumber };
    }, TX_OPTIONS);
  }

  // ─── FORMAT RESPONSE ────────────────────────────────────────
  // Modal hanya untuk admin (role dari database, bukan dari token)
  private formatTransaction(trx: TransactionWithRelations, role: string) {
    return {
      id: trx.id,
      invoiceNumber: trx.invoiceNumber,
      userId: trx.userId,
      userName: trx.user.name,
      status: trx.status,
      paymentMethod: trx.paymentMethod,
      totalAmount: Number(trx.totalAmount),
      paidAmount: Number(trx.paidAmount),
      changeAmount: Number(trx.changeAmount),
      notes: trx.notes,
      createdAt: trx.createdAt.toISOString(),
      items: trx.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        productName: item.product.name,
        quantity: item.quantity,
        packageId: item.packageId,
        packageName: item.packageName,
        qtyPerPackage: item.qtyPerPackage,
        packageQuantity: item.packageQuantity,
        buyPrice: role === 'ADMIN' ? Number(item.buyPrice) : null,
        sellPrice: Number(item.sellPrice),
        subtotal: Number(item.subtotal),
      })),
    };
  }
}