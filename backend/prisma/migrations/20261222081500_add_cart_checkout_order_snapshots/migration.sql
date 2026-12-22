-- AlterTable
ALTER TABLE "Address" ADD COLUMN     "isArchived" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isDefault" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "CartItem" ADD COLUMN     "customizationId" TEXT;

-- AlterTable
ALTER TABLE "Customization" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "publicId" TEXT,
ALTER COLUMN "imageUrl" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "notes" TEXT,
ADD COLUMN     "paymentMethod" TEXT NOT NULL DEFAULT 'COD',
ADD COLUMN     "shippingAddress" JSONB;

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "customizationId" TEXT,
ADD COLUMN     "customizationSnapshot" JSONB,
ADD COLUMN     "imageUrl" TEXT,
ADD COLUMN     "sku" TEXT,
ADD COLUMN     "variantId" TEXT,
ADD COLUMN     "variantName" TEXT,
ADD COLUMN     "variantValue" TEXT;

-- CreateIndex
CREATE INDEX "Address_userId_isArchived_idx" ON "Address"("userId", "isArchived");

-- CreateIndex
CREATE UNIQUE INDEX "CartItem_customizationId_key" ON "CartItem"("customizationId");

-- CreateIndex
CREATE INDEX "CartItem_customizationId_idx" ON "CartItem"("customizationId");

-- CreateIndex
CREATE INDEX "OrderItem_variantId_idx" ON "OrderItem"("variantId");

-- CreateIndex
CREATE INDEX "OrderItem_customizationId_idx" ON "OrderItem"("customizationId");

-- AddForeignKey
ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_customizationId_fkey" FOREIGN KEY ("customizationId") REFERENCES "Customization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_customizationId_fkey" FOREIGN KEY ("customizationId") REFERENCES "Customization"("id") ON DELETE SET NULL ON UPDATE CASCADE;
