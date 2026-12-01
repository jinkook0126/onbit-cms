-- 기존 회사에 계약취소 상담 상태를 추가한다. 같은 이름이 있으면 건너뛴다.
INSERT INTO "consultation_status_options" (
    "id",
    "company_id",
    "name",
    "code",
    "sort_order",
    "is_active",
    "created_at",
    "updated_at"
)
SELECT
    gen_random_uuid(),
    company."id",
    '계약취소',
    'CONTRACT_CANCELLED',
    5,
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "companies" AS company
WHERE NOT EXISTS (
    SELECT 1
    FROM "consultation_status_options" AS status
    WHERE status."company_id" = company."id"
      AND (
        status."code" = 'CONTRACT_CANCELLED'
        OR status."name" = '계약취소'
      )
);

ALTER TABLE "customer_cases"
ADD COLUMN "cancelled_on" DATE,
ADD COLUMN "cancel_reason" TEXT,
ADD COLUMN "expected_refund_amount" INTEGER,
ADD COLUMN "adjusted_retainer_fee" INTEGER,
ADD COLUMN "adjustment_paid_on" DATE;

ALTER TABLE "customer_cases"
ADD CONSTRAINT "customer_cases_cancellation_check" CHECK (
    (
        "cancelled_on" IS NULL
        AND "cancel_reason" IS NULL
        AND "expected_refund_amount" IS NULL
        AND "adjusted_retainer_fee" IS NULL
        AND "adjustment_paid_on" IS NULL
    )
    OR (
        "cancelled_on" IS NOT NULL
        AND "cancel_reason" IS NOT NULL
        AND length(btrim("cancel_reason")) > 0
        AND "expected_refund_amount" IS NOT NULL
        AND "expected_refund_amount" >= 0
        AND "expected_refund_amount" <= 2000000000
        AND (
            (
                "adjusted_retainer_fee" IS NULL
                AND "adjustment_paid_on" IS NULL
            )
            OR (
                "adjusted_retainer_fee" IS NOT NULL
                AND "adjusted_retainer_fee" >= 0
                AND "adjusted_retainer_fee" <= 2000000000
                AND "adjustment_paid_on" IS NOT NULL
            )
        )
    )
);
