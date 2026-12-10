-- AlterTable
ALTER TABLE "company_profile" 
ADD COLUMN "logo_url" TEXT,
ADD COLUMN "bank_name" TEXT,
ADD COLUMN "account_number" TEXT,
ADD COLUMN "iban" TEXT,
ADD COLUMN "default_tax_rate" DECIMAL(5,2) NOT NULL DEFAULT 10,
ADD COLUMN "default_quote_validity_days" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "terms_and_conditions" TEXT;
