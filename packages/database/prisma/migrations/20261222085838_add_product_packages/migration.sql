-- AlterTable
ALTER TABLE "purchase_items" ADD COLUMN     "package_id" TEXT,
ADD COLUMN     "package_name" TEXT,
ADD COLUMN     "package_quantity" INTEGER,
ADD COLUMN     "qty_per_package" INTEGER;

-- AlterTable
ALTER TABLE "transaction_items" ADD COLUMN     "package_id" TEXT,
ADD COLUMN     "package_name" TEXT,
ADD COLUMN     "package_quantity" INTEGER,
ADD COLUMN     "qty_per_package" INTEGER;

-- CreateTable
CREATE TABLE "product_packages" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "qty_per_package" INTEGER NOT NULL,
    "can_buy" BOOLEAN NOT NULL,
    "can_sell" BOOLEAN NOT NULL,
    "sell_price" DECIMAL(12,2),
    "barcode" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_packages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "product_packages_barcode_key" ON "product_packages"("barcode");

-- CreateIndex
CREATE INDEX "product_packages_product_id_idx" ON "product_packages"("product_id");

-- AddForeignKey
ALTER TABLE "product_packages" ADD CONSTRAINT "product_packages_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transaction_items" ADD CONSTRAINT "transaction_items_package_id_fkey" FOREIGN KEY ("package_id") REFERENCES "product_packages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_package_id_fkey" FOREIGN KEY ("package_id") REFERENCES "product_packages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECK (ADR 0009). sell_price diuji IS NOT NULL karena CHECK yang bernilai NULL dianggap lolos.
ALTER TABLE "product_packages"
  ADD CONSTRAINT "product_packages_qty_min" CHECK ("qty_per_package" >= 2),
  ADD CONSTRAINT "product_packages_buy_or_sell" CHECK ("can_buy" OR "can_sell"),
  ADD CONSTRAINT "product_packages_sell_price" CHECK (NOT "can_sell" OR ("sell_price" IS NOT NULL AND "sell_price" > 0));
