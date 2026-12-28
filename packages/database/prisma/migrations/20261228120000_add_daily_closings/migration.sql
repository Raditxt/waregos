-- CreateTable
CREATE TABLE "daily_closings" (
    "id" TEXT NOT NULL,
    "closing_date" DATE NOT NULL,
    "expected_cash" DECIMAL(12,2) NOT NULL,
    "actual_cash" DECIMAL(12,2) NOT NULL,
    "notes" TEXT,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "daily_closings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "daily_closings_closing_date_created_at_idx" ON "daily_closings"("closing_date", "created_at");

-- AddForeignKey
ALTER TABLE "daily_closings" ADD CONSTRAINT "daily_closings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECK (ADR 0011). notes diuji IS NOT NULL karena CHECK yang bernilai NULL dianggap lolos.
ALTER TABLE "daily_closings"
  ADD CONSTRAINT "daily_closings_cash_non_negative" CHECK ("actual_cash" >= 0 AND "expected_cash" >= 0),
  ADD CONSTRAINT "daily_closings_note_when_different" CHECK ("actual_cash" = "expected_cash" OR ("notes" IS NOT NULL AND btrim("notes") <> ''));
