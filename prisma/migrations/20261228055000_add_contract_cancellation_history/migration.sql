-- CreateTable
CREATE TABLE "customer_contract_cancellations" (
    "id" UUID NOT NULL,
    "customer_case_id" UUID NOT NULL,
    "cancelled_on" DATE NOT NULL,
    "cancel_reason" TEXT NOT NULL,
    "expected_refund_amount" INTEGER NOT NULL,
    "adjusted_retainer_fee" INTEGER,
    "adjustment_paid_on" DATE,
    "refunded_amount" INTEGER,
    "refund_completed_on" DATE,
    "restored_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_contract_cancellations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "customer_contract_cancellations_customer_case_id_idx" ON "customer_contract_cancellations"("customer_case_id");

-- CreateIndex
CREATE INDEX "customer_contract_cancellations_restored_by_id_idx" ON "customer_contract_cancellations"("restored_by_id");

-- CreateIndex
CREATE INDEX "customer_contract_cancellations_refund_completed_on_idx" ON "customer_contract_cancellations"("refund_completed_on");

-- AddForeignKey
ALTER TABLE "customer_contract_cancellations" ADD CONSTRAINT "customer_contract_cancellations_customer_case_id_fkey" FOREIGN KEY ("customer_case_id") REFERENCES "customer_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_contract_cancellations" ADD CONSTRAINT "customer_contract_cancellations_restored_by_id_fkey" FOREIGN KEY ("restored_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
