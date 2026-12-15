-- CreateTable
CREATE TABLE "installment_plan_memos" (
    "id" UUID NOT NULL,
    "customer_case_id" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "actor_id" UUID,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "installment_plan_memos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "installment_plan_memos_actor_id_idx" ON "installment_plan_memos"("actor_id");

-- CreateIndex
CREATE INDEX "installment_plan_memos_updated_by_id_idx" ON "installment_plan_memos"("updated_by_id");

-- CreateIndex
CREATE INDEX "installment_plan_memos_customer_case_id_created_at_idx" ON "installment_plan_memos"("customer_case_id", "created_at");

-- AddForeignKey
ALTER TABLE "installment_plan_memos" ADD CONSTRAINT "installment_plan_memos_customer_case_id_fkey" FOREIGN KEY ("customer_case_id") REFERENCES "customer_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "installment_plan_memos" ADD CONSTRAINT "installment_plan_memos_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "installment_plan_memos" ADD CONSTRAINT "installment_plan_memos_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
