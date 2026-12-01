ALTER TYPE "installment_kind" ADD VALUE 'ADJUSTMENT';

ALTER TABLE "customer_cases"
ADD COLUMN "refunded_amount" INTEGER,
ADD COLUMN "refund_completed_on" DATE;

ALTER TABLE "customer_cases" DROP CONSTRAINT "customer_cases_cancellation_check";

ALTER TABLE "customer_cases"
ADD CONSTRAINT "customer_cases_cancellation_check" CHECK (
    (
        "cancelled_on" IS NULL
        AND "cancel_reason" IS NULL
        AND "expected_refund_amount" IS NULL
        AND "adjusted_retainer_fee" IS NULL
        AND "adjustment_paid_on" IS NULL
        AND "refunded_amount" IS NULL
        AND "refund_completed_on" IS NULL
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
        AND (
            (
                "refunded_amount" IS NULL
                AND "refund_completed_on" IS NULL
            )
            OR (
                "refunded_amount" IS NOT NULL
                AND "refunded_amount" >= 0
                AND "refunded_amount" <= 2000000000
                AND "refund_completed_on" IS NOT NULL
            )
        )
    )
);
