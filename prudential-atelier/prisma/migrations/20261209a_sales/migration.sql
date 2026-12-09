-- Timed sales set up in admin: chosen products, % off each, start and end.
CREATE TYPE "SaleStatus" AS ENUM ('SCHEDULED', 'LIVE', 'ENDED');

CREATE TABLE "Sale" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "percentOff" DOUBLE PRECISION NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "status" "SaleStatus" NOT NULL DEFAULT 'SCHEDULED',
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Sale_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SaleProduct" (
    "id" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "percentOff" DOUBLE PRECISION NOT NULL,
    "prevIsOnSale" BOOLEAN,
    "prevSaleEndsAt" TIMESTAMP(3),
    "prevVariantSales" JSONB,
    CONSTRAINT "SaleProduct_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Sale_status_startsAt_idx" ON "Sale"("status", "startsAt");
CREATE INDEX "Sale_status_endsAt_idx" ON "Sale"("status", "endsAt");
CREATE UNIQUE INDEX "SaleProduct_saleId_productId_key" ON "SaleProduct"("saleId", "productId");
CREATE INDEX "SaleProduct_productId_idx" ON "SaleProduct"("productId");

ALTER TABLE "SaleProduct" ADD CONSTRAINT "SaleProduct_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SaleProduct" ADD CONSTRAINT "SaleProduct_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
