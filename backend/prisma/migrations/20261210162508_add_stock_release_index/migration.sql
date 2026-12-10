-- Partial index for the stock release job (Prisma cannot declare partial indexes).
CREATE INDEX "transaction_unreleased_failed_idx" ON "transaction"("id") WHERE "status" IN ('DECLINED', 'VOIDED', 'ERROR') AND "stock_released_at" IS NULL;
