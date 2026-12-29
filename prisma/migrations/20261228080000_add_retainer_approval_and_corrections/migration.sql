-- CreateEnum
CREATE TYPE "retainer_change_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "customer_cases" ADD COLUMN     "refund_dismissed_at" TIMESTAMPTZ(6),
ADD COLUMN     "refund_voided_at" TIMESTAMPTZ(6),
ADD COLUMN     "restored_on" DATE;

-- AlterTable
ALTER TABLE "customer_contract_cancellations" ADD COLUMN     "refund_dismissed_at" TIMESTAMPTZ(6),
ADD COLUMN     "refund_voided_at" TIMESTAMPTZ(6),
ADD COLUMN     "restored_on" DATE,
ADD COLUMN     "retainer_fee" INTEGER;

-- AlterTable
ALTER TABLE "customer_installments" ADD COLUMN     "closed_amount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "closed_on" DATE,
ADD COLUMN     "closed_reason" TEXT,
ADD COLUMN     "original_sequence" INTEGER;

-- AlterTable
ALTER TABLE "installment_payments" ADD COLUMN     "voided_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "installment_refunds" ADD COLUMN     "voided_at" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "retainer_change_requests" (
    "id" UUID NOT NULL,
    "customer_case_id" UUID NOT NULL,
    "source" TEXT NOT NULL,
    "previous_amount" INTEGER NOT NULL,
    "requested_amount" INTEGER NOT NULL,
    "previous_balance" INTEGER NOT NULL,
    "requested_balance" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "retainer_change_status" NOT NULL DEFAULT 'PENDING',
    "payload" JSONB,
    "requested_by_id" UUID NOT NULL,
    "processed_by_id" UUID,
    "processed_at" TIMESTAMPTZ(6),
    "review_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retainer_change_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_audits" (
    "id" UUID NOT NULL,
    "customer_case_id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "target_type" TEXT,
    "target_id" TEXT,
    "request_id" UUID,
    "requested_by_id" UUID NOT NULL,
    "processed_by_id" UUID,
    "before_amount" INTEGER,
    "after_amount" INTEGER,
    "before_on" DATE,
    "after_on" DATE,
    "reason" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "details" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_audits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "retainer_change_requests_customer_case_id_status_idx" ON "retainer_change_requests"("customer_case_id", "status");

-- CreateIndex
CREATE INDEX "retainer_change_requests_requested_by_id_idx" ON "retainer_change_requests"("requested_by_id");

-- CreateIndex
CREATE INDEX "retainer_change_requests_processed_by_id_idx" ON "retainer_change_requests"("processed_by_id");

-- CreateIndex
CREATE INDEX "contract_audits_customer_case_id_created_at_idx" ON "contract_audits"("customer_case_id", "created_at");

-- CreateIndex
CREATE INDEX "contract_audits_requested_by_id_idx" ON "contract_audits"("requested_by_id");

-- CreateIndex
CREATE INDEX "contract_audits_processed_by_id_idx" ON "contract_audits"("processed_by_id");

-- AddForeignKey
ALTER TABLE "retainer_change_requests" ADD CONSTRAINT "retainer_change_requests_customer_case_id_fkey" FOREIGN KEY ("customer_case_id") REFERENCES "customer_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retainer_change_requests" ADD CONSTRAINT "retainer_change_requests_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retainer_change_requests" ADD CONSTRAINT "retainer_change_requests_processed_by_id_fkey" FOREIGN KEY ("processed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_audits" ADD CONSTRAINT "contract_audits_customer_case_id_fkey" FOREIGN KEY ("customer_case_id") REFERENCES "customer_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_audits" ADD CONSTRAINT "contract_audits_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_audits" ADD CONSTRAINT "contract_audits_processed_by_id_fkey" FOREIGN KEY ("processed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 같은 계약의 승인 대기 요청은 하나만 허용한다.
CREATE UNIQUE INDEX "retainer_change_requests_one_pending_key"
ON "retainer_change_requests"("customer_case_id") WHERE "status" = 'PENDING';

-- 기존 재수임 이력의 재수임일은 처리 시각의 한국 날짜로 채운다.
UPDATE "customer_contract_cancellations"
SET "restored_on" = ("created_at" AT TIME ZONE 'Asia/Seoul')::date;

UPDATE "customer_cases" AS c
SET "restored_on" = h."restored_on"
FROM (
  SELECT DISTINCT ON ("customer_case_id") "customer_case_id", "restored_on"
  FROM "customer_contract_cancellations"
  ORDER BY "customer_case_id", "created_at" DESC
) AS h
WHERE c."id" = h."customer_case_id";

-- 기존 계약취소 고객에게 남아 있던 미납 일정을 종료 이력으로 옮긴다.
-- 취소 후 별도로 등록한 조정 수임료 일정은 유지한다.
WITH targets AS (
  SELECT i."id", c."cancelled_on",
         ROW_NUMBER() OVER (PARTITION BY i."customer_case_id" ORDER BY i."sequence", i."id") AS n
  FROM "customer_installments" AS i
  JOIN "customer_cases" AS c ON c."id" = i."customer_case_id"
  WHERE c."cancelled_on" IS NOT NULL
    AND i."kind" <> 'ADJUSTMENT'
    AND i."scheduled_amount" > i."received_amount"
)
UPDATE "customer_installments" AS i
SET "closed_on" = t."cancelled_on",
    "closed_reason" = '계약취소',
    "closed_amount" = i."scheduled_amount" - i."received_amount",
    "original_sequence" = i."sequence",
    "sequence" = -t.n
FROM targets AS t
WHERE i."id" = t."id";

ALTER TABLE "retainer_change_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "contract_audits" ENABLE ROW LEVEL SECURITY;
