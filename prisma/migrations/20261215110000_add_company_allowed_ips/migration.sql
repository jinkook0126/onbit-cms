-- CreateTable
CREATE TABLE "company_allowed_ips" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "address" VARCHAR(45) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "company_allowed_ips_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "company_allowed_ips_company_id_address_key" ON "company_allowed_ips"("company_id", "address");

-- AddForeignKey
ALTER TABLE "company_allowed_ips" ADD CONSTRAINT "company_allowed_ips_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
