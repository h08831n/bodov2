-- Consolidated H1 Business Core Migration (clean, manually reviewed SQL)
-- Covers: Company settings hardening, Contacts, UoMs, Products, Sales, Invoice Share Links,
--         Purchases & Allocations, Sourcing Inquiries, CRM Leads, Daily Prices, Weighbridge Slips

-- AlterTable company_profile (default currency IRT, drop URL logo usage, add invoice settings)
ALTER TABLE "company_profile"
    ADD COLUMN "bank_name" TEXT,
    ADD COLUMN "account_number" TEXT,
    ADD COLUMN "iban" TEXT,
    ADD COLUMN "default_tax_rate" DECIMAL(5,2) NOT NULL DEFAULT 10,
    ADD COLUMN "default_quote_validity_days" INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN "terms_and_conditions" TEXT,
    ALTER COLUMN "default_currency_code" SET DEFAULT 'IRT';

-- CreateEnum
CREATE TYPE "ContactType" AS ENUM ('CUSTOMER', 'SUPPLIER', 'TRANSPORTER', 'PARTNER');
CREATE TYPE "ProductCategoryType" AS ENUM ('REBAR', 'BEAM', 'SHEET', 'PROFILE', 'PIPE', 'WIRE', 'OTHER');
CREATE TYPE "ProductType" AS ENUM ('STORABLE', 'CONSUMABLE', 'SERVICE');
CREATE TYPE "InvoicingPolicy" AS ENUM ('ORDERED', 'DELIVERED');
CREATE TYPE "UomType" AS ENUM ('REFERENCE', 'BIGGER', 'SMALLER');
CREATE TYPE "SaleOrderStage" AS ENUM ('DRAFT', 'SENT', 'CONFIRMED', 'LOST', 'CANCELLED');
CREATE TYPE "PurchaseOrderStage" AS ENUM ('RFQ', 'RFQ_SENT', 'PURCHASE_ORDER', 'DONE', 'CANCELLED');
CREATE TYPE "AllocationStatus" AS ENUM ('COMMITTED', 'FULFILLED', 'RELEASED');
CREATE TYPE "CrmStage" AS ENUM ('NEW', 'CONTACTED', 'NEEDS_ANALYSIS', 'QUOTED', 'NEGOTIATION', 'WON', 'LOST');

-- CreateTable contacts
CREATE TABLE "contacts" (
    "id" UUID NOT NULL,
    "type" "ContactType" NOT NULL DEFAULT 'CUSTOMER',
    "name" TEXT NOT NULL,
    "company_name" TEXT,
    "national_id" TEXT,
    "economic_code" TEXT,
    "phone" TEXT,
    "mobile" TEXT,
    "email" TEXT,
    "city" TEXT,
    "address" TEXT,
    "currency_code" TEXT NOT NULL DEFAULT 'IRT',
    "balance" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "credit_limit" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable uom_categories
CREATE TABLE "uom_categories" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "uom_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable uoms
CREATE TABLE "uoms" (
    "id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "uom_type" "UomType" NOT NULL DEFAULT 'REFERENCE',
    "factor" DECIMAL(12,6) NOT NULL DEFAULT 1,
    "rounding" DECIMAL(12,6) NOT NULL DEFAULT 0.001,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "uoms_pkey" PRIMARY KEY ("id")
);

-- CreateTable product_categories
CREATE TABLE "product_categories" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "parent_id" UUID,
    "full_path" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "product_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable product_attributes
CREATE TABLE "product_attributes" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "display_type" TEXT NOT NULL DEFAULT 'radio',
    "sequence" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "product_attributes_pkey" PRIMARY KEY ("id")
);

-- CreateTable product_attribute_values
CREATE TABLE "product_attribute_values" (
    "id" UUID NOT NULL,
    "attribute_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "product_attribute_values_pkey" PRIMARY KEY ("id")
);

-- CreateTable product_templates
CREATE TABLE "product_templates" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" "ProductType" NOT NULL DEFAULT 'STORABLE',
    "invoicing_policy" "InvoicingPolicy" NOT NULL DEFAULT 'ORDERED',
    "category_id" UUID,
    "default_code" TEXT,
    "barcode" TEXT,
    "currency_code" TEXT NOT NULL DEFAULT 'IRT',
    "sales_price" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "cost_price" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "uom_id" UUID,
    "purchase_uom_id" UUID,
    "can_be_sold" BOOLEAN NOT NULL DEFAULT true,
    "can_be_purchased" BOOLEAN NOT NULL DEFAULT true,
    "description_sale" TEXT,
    "description_purchase" TEXT,
    "internal_notes" TEXT,
    "weight_kg" DECIMAL(12,3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "product_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable products
CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "template_id" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "ProductCategoryType" NOT NULL DEFAULT 'REBAR',
    "mill" TEXT NOT NULL DEFAULT '',
    "standard" TEXT NOT NULL DEFAULT '',
    "size" TEXT NOT NULL DEFAULT '',
    "default_sales_uom_id" UUID NOT NULL,
    "currency_code" TEXT NOT NULL DEFAULT 'IRT',
    "sales_price" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "price_extra" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "barcode" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable product_sales_uoms (allowed sales UoMs per product, may cross categories)
CREATE TABLE "product_sales_uoms" (
    "product_id" UUID NOT NULL,
    "uom_id" UUID NOT NULL,

    CONSTRAINT "product_sales_uoms_pkey" PRIMARY KEY ("product_id", "uom_id")
);

-- CreateTable product_variant_attribute_values
CREATE TABLE "product_variant_attribute_values" (
    "variant_id" UUID NOT NULL,
    "attribute_value_id" UUID NOT NULL,

    CONSTRAINT "product_variant_attribute_values_pkey" PRIMARY KEY ("variant_id", "attribute_value_id")
);

-- CreateTable product_supplier_info
CREATE TABLE "product_supplier_info" (
    "id" UUID NOT NULL,
    "template_id" UUID,
    "variant_id" UUID,
    "vendor_id" UUID NOT NULL,
    "vendor_name" TEXT NOT NULL,
    "vendor_product_code" TEXT,
    "vendor_product_name" TEXT,
    "min_quantity" DECIMAL(18,3) NOT NULL DEFAULT 1,
    "currency_code" TEXT NOT NULL DEFAULT 'IRT',
    "price" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "lead_time_days" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "product_supplier_info_pkey" PRIMARY KEY ("id")
);

-- CreateTable sale_orders
CREATE TABLE "sale_orders" (
    "id" UUID NOT NULL,
    "quotation_no" TEXT NOT NULL,
    "order_no" TEXT,
    "customer_id" UUID NOT NULL,
    "customer_name" TEXT NOT NULL,
    "stage" "SaleOrderStage" NOT NULL DEFAULT 'DRAFT',
    "date" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiry_date" TIMESTAMPTZ(3),
    "salesperson_id" UUID,
    "salesperson_name" TEXT,
    "currency_code" TEXT NOT NULL DEFAULT 'IRT',
    "subtotal" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "tax_amount" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "freight_amount" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "grand_total" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "total_weight_kg" DECIMAL(18,3),
    "shipping_address" TEXT,
    "portal_token_hash" TEXT,
    "portal_token_expires_at" TIMESTAMPTZ(3),
    "portal_token_revoked_at" TIMESTAMPTZ(3),
    "lost_reason_id" UUID,
    "lost_notes" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "sale_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable sale_order_lines
CREATE TABLE "sale_order_lines" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "product_id" UUID,
    "product_name" TEXT NOT NULL,
    "mill" TEXT NOT NULL DEFAULT '',
    "uom_id" UUID NOT NULL,
    "quantity" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "unit_price" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "tax_percent" DECIMAL(5,2) NOT NULL DEFAULT 10,
    "total_price" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "weight_kg" DECIMAL(18,3),
    "allocated_quantity" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sale_order_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable invoice_share_links
CREATE TABLE "invoice_share_links" (
    "id" UUID NOT NULL,
    "sale_order_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_share_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable sourcing_inquiries
CREATE TABLE "sourcing_inquiries" (
    "id" UUID NOT NULL,
    "inquiry_no" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "stage" TEXT NOT NULL DEFAULT 'OPEN',
    "sale_order_id" UUID,
    "currency_code" TEXT NOT NULL DEFAULT 'IRT',
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "sourcing_inquiries_pkey" PRIMARY KEY ("id")
);

-- CreateTable sourcing_inquiry_lines
CREATE TABLE "sourcing_inquiry_lines" (
    "id" UUID NOT NULL,
    "inquiry_id" UUID NOT NULL,
    "product_id" UUID,
    "product_name" TEXT NOT NULL,
    "mill" TEXT NOT NULL DEFAULT '',
    "uom_id" UUID NOT NULL,
    "quantity" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "target_price" DECIMAL(20,4),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sourcing_inquiry_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable purchase_orders
CREATE TABLE "purchase_orders" (
    "id" UUID NOT NULL,
    "order_no" TEXT NOT NULL,
    "vendor_id" UUID NOT NULL,
    "vendor_name" TEXT NOT NULL,
    "stage" "PurchaseOrderStage" NOT NULL DEFAULT 'RFQ',
    "date" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "delivery_date" TIMESTAMPTZ(3),
    "buyer_id" UUID,
    "buyer_name" TEXT,
    "currency_code" TEXT NOT NULL DEFAULT 'IRT',
    "subtotal" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "tax_amount" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "grand_total" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "total_weight_kg" DECIMAL(18,3),
    "inquiry_id" UUID,
    "notes" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "purchase_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable purchase_order_lines
CREATE TABLE "purchase_order_lines" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "product_id" UUID,
    "product_name" TEXT NOT NULL,
    "mill" TEXT NOT NULL DEFAULT '',
    "uom_id" UUID NOT NULL,
    "quantity" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "unit_price" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "tax_percent" DECIMAL(5,2) NOT NULL DEFAULT 10,
    "total_price" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "weight_kg" DECIMAL(18,3),
    "allocated_quantity" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "received_quantity" DECIMAL(18,3) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "purchase_order_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable purchase_sale_allocations
CREATE TABLE "purchase_sale_allocations" (
    "id" UUID NOT NULL,
    "sale_order_line_id" UUID NOT NULL,
    "purchase_order_line_id" UUID NOT NULL,
    "allocated_quantity" DECIMAL(18,3) NOT NULL,
    "status" "AllocationStatus" NOT NULL DEFAULT 'COMMITTED',
    "notes" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "purchase_sale_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable crm_leads
CREATE TABLE "crm_leads" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "contact_id" UUID,
    "contact_name" TEXT NOT NULL,
    "contact_phone" TEXT,
    "stage" "CrmStage" NOT NULL DEFAULT 'NEW',
    "priority" INTEGER NOT NULL DEFAULT 1,
    "currency_code" TEXT NOT NULL DEFAULT 'IRT',
    "expected_revenue" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "expected_weight_kg" DECIMAL(18,3),
    "probability" INTEGER NOT NULL DEFAULT 20,
    "salesperson_id" UUID,
    "salesperson_name" TEXT,
    "lost_reason_id" UUID,
    "lost_notes" TEXT,
    "sale_order_id" UUID,
    "tags" JSONB NOT NULL DEFAULT '[]',
    "notes" TEXT,
    "close_date" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "crm_leads_pkey" PRIMARY KEY ("id")
);

-- CreateTable daily_prices
CREATE TABLE "daily_prices" (
    "id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "product_id" UUID,
    "product_name" TEXT NOT NULL,
    "category" "ProductCategoryType" NOT NULL DEFAULT 'REBAR',
    "mill" TEXT NOT NULL DEFAULT '',
    "size" TEXT NOT NULL DEFAULT '',
    "standard" TEXT NOT NULL DEFAULT '',
    "uom_id" UUID NOT NULL,
    "currency_code" TEXT NOT NULL DEFAULT 'IRT',
    "price" DECIMAL(20,4) NOT NULL,
    "prev_price" DECIMAL(20,4),
    "price_change" DECIMAL(20,4),
    "published" BOOLEAN NOT NULL DEFAULT true,
    "announced_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "daily_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable weighbridge_slips
CREATE TABLE "weighbridge_slips" (
    "id" UUID NOT NULL,
    "slip_no" TEXT NOT NULL,
    "sale_order_id" UUID,
    "customer_id" UUID,
    "customer_name" TEXT NOT NULL,
    "net_weight_kg" DECIMAL(18,3) NOT NULL,
    "vehicle_plate" TEXT NOT NULL,
    "waybill_no" TEXT,
    "driver_name" TEXT,
    "driver_mobile" TEXT,
    "scale_name" TEXT,
    "operator_name" TEXT,
    "weighed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "weighbridge_slips_pkey" PRIMARY KEY ("id")
);

-- Unique Indexes
CREATE UNIQUE INDEX "uom_categories_name_key" ON "uom_categories"("name");
CREATE UNIQUE INDEX "uoms_category_id_name_key" ON "uoms"("category_id", "name");
CREATE UNIQUE INDEX "product_attributes_name_key" ON "product_attributes"("name");
CREATE UNIQUE INDEX "product_attribute_values_attribute_id_name_key" ON "product_attribute_values"("attribute_id", "name");
CREATE UNIQUE INDEX "products_code_key" ON "products"("code");
CREATE UNIQUE INDEX "sale_orders_quotation_no_key" ON "sale_orders"("quotation_no");
CREATE UNIQUE INDEX "sale_orders_order_no_key" ON "sale_orders"("order_no");
CREATE UNIQUE INDEX "sale_orders_portal_token_hash_key" ON "sale_orders"("portal_token_hash");
CREATE UNIQUE INDEX "invoice_share_links_token_hash_key" ON "invoice_share_links"("token_hash");
CREATE UNIQUE INDEX "purchase_orders_order_no_key" ON "purchase_orders"("order_no");
CREATE UNIQUE INDEX "sourcing_inquiries_inquiry_no_key" ON "sourcing_inquiries"("inquiry_no");
CREATE UNIQUE INDEX "weighbridge_slips_slip_no_key" ON "weighbridge_slips"("slip_no");

-- Regular Indexes
CREATE INDEX "contacts_type_is_active_idx" ON "contacts"("type", "is_active");
CREATE INDEX "contacts_name_idx" ON "contacts"("name");
CREATE INDEX "contacts_mobile_idx" ON "contacts"("mobile");
CREATE INDEX "product_templates_name_idx" ON "product_templates"("name");
CREATE INDEX "product_templates_default_code_idx" ON "product_templates"("default_code");
CREATE INDEX "products_category_is_active_idx" ON "products"("category", "is_active");
CREATE INDEX "products_mill_idx" ON "products"("mill");
CREATE INDEX "product_supplier_info_vendor_id_idx" ON "product_supplier_info"("vendor_id");
CREATE INDEX "sale_orders_stage_date_idx" ON "sale_orders"("stage", "date" DESC);
CREATE INDEX "sale_orders_customer_id_idx" ON "sale_orders"("customer_id");
CREATE INDEX "sale_orders_currency_code_idx" ON "sale_orders"("currency_code");
CREATE INDEX "sale_order_lines_order_id_idx" ON "sale_order_lines"("order_id");
CREATE INDEX "invoice_share_links_sale_order_id_idx" ON "invoice_share_links"("sale_order_id");
CREATE INDEX "purchase_orders_stage_date_idx" ON "purchase_orders"("stage", "date" DESC);
CREATE INDEX "purchase_orders_vendor_id_idx" ON "purchase_orders"("vendor_id");
CREATE INDEX "purchase_orders_currency_code_idx" ON "purchase_orders"("currency_code");
CREATE INDEX "purchase_order_lines_order_id_idx" ON "purchase_order_lines"("order_id");
CREATE INDEX "purchase_sale_allocations_sale_order_line_id_idx" ON "purchase_sale_allocations"("sale_order_line_id");
CREATE INDEX "purchase_sale_allocations_purchase_order_line_id_idx" ON "purchase_sale_allocations"("purchase_order_line_id");
CREATE INDEX "sourcing_inquiries_stage_idx" ON "sourcing_inquiries"("stage");
CREATE INDEX "sourcing_inquiry_lines_inquiry_id_idx" ON "sourcing_inquiry_lines"("inquiry_id");
CREATE INDEX "crm_leads_stage_created_at_idx" ON "crm_leads"("stage", "created_at" DESC);
CREATE INDEX "crm_leads_contact_id_idx" ON "crm_leads"("contact_id");
CREATE INDEX "crm_leads_salesperson_id_idx" ON "crm_leads"("salesperson_id");
CREATE INDEX "crm_leads_currency_code_idx" ON "crm_leads"("currency_code");
CREATE INDEX "daily_prices_date_category_idx" ON "daily_prices"("date" DESC, "category");
CREATE INDEX "daily_prices_mill_idx" ON "daily_prices"("mill");
CREATE INDEX "daily_prices_currency_code_idx" ON "daily_prices"("currency_code");
CREATE INDEX "weighbridge_slips_sale_order_id_idx" ON "weighbridge_slips"("sale_order_id");
CREATE INDEX "weighbridge_slips_customer_id_idx" ON "weighbridge_slips"("customer_id");
CREATE INDEX "weighbridge_slips_weighed_at_idx" ON "weighbridge_slips"("weighed_at" DESC);
CREATE INDEX "weighbridge_slips_vehicle_plate_idx" ON "weighbridge_slips"("vehicle_plate");

-- Foreign Keys
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "uoms" ADD CONSTRAINT "uoms_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "uom_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "product_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "product_attribute_values" ADD CONSTRAINT "product_attribute_values_attribute_id_fkey" FOREIGN KEY ("attribute_id") REFERENCES "product_attributes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_templates" ADD CONSTRAINT "product_templates_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "product_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "product_templates" ADD CONSTRAINT "product_templates_uom_id_fkey" FOREIGN KEY ("uom_id") REFERENCES "uoms"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "product_templates" ADD CONSTRAINT "product_templates_purchase_uom_id_fkey" FOREIGN KEY ("purchase_uom_id") REFERENCES "uoms"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "product_templates" ADD CONSTRAINT "product_templates_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "products" ADD CONSTRAINT "products_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "product_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "products" ADD CONSTRAINT "products_default_sales_uom_id_fkey" FOREIGN KEY ("default_sales_uom_id") REFERENCES "uoms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "products" ADD CONSTRAINT "products_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "product_sales_uoms" ADD CONSTRAINT "product_sales_uoms_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_sales_uoms" ADD CONSTRAINT "product_sales_uoms_uom_id_fkey" FOREIGN KEY ("uom_id") REFERENCES "uoms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "product_variant_attribute_values" ADD CONSTRAINT "product_variant_attribute_values_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_variant_attribute_values" ADD CONSTRAINT "product_variant_attribute_values_attribute_value_id_fkey" FOREIGN KEY ("attribute_value_id") REFERENCES "product_attribute_values"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_supplier_info" ADD CONSTRAINT "product_supplier_info_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "product_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_supplier_info" ADD CONSTRAINT "product_supplier_info_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_supplier_info" ADD CONSTRAINT "product_supplier_info_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "contacts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "product_supplier_info" ADD CONSTRAINT "product_supplier_info_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sale_orders" ADD CONSTRAINT "sale_orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "contacts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sale_orders" ADD CONSTRAINT "sale_orders_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sale_order_lines" ADD CONSTRAINT "sale_order_lines_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "sale_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sale_order_lines" ADD CONSTRAINT "sale_order_lines_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "sale_order_lines" ADD CONSTRAINT "sale_order_lines_uom_id_fkey" FOREIGN KEY ("uom_id") REFERENCES "uoms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "invoice_share_links" ADD CONSTRAINT "invoice_share_links_sale_order_id_fkey" FOREIGN KEY ("sale_order_id") REFERENCES "sale_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sourcing_inquiries" ADD CONSTRAINT "sourcing_inquiries_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sourcing_inquiry_lines" ADD CONSTRAINT "sourcing_inquiry_lines_inquiry_id_fkey" FOREIGN KEY ("inquiry_id") REFERENCES "sourcing_inquiries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sourcing_inquiry_lines" ADD CONSTRAINT "sourcing_inquiry_lines_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "sourcing_inquiry_lines" ADD CONSTRAINT "sourcing_inquiry_lines_uom_id_fkey" FOREIGN KEY ("uom_id") REFERENCES "uoms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "contacts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_inquiry_id_fkey" FOREIGN KEY ("inquiry_id") REFERENCES "sourcing_inquiries"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "purchase_order_lines" ADD CONSTRAINT "purchase_order_lines_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "purchase_order_lines" ADD CONSTRAINT "purchase_order_lines_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "purchase_order_lines" ADD CONSTRAINT "purchase_order_lines_uom_id_fkey" FOREIGN KEY ("uom_id") REFERENCES "uoms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase_sale_allocations" ADD CONSTRAINT "purchase_sale_allocations_sale_order_line_id_fkey" FOREIGN KEY ("sale_order_line_id") REFERENCES "sale_order_lines"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "purchase_sale_allocations" ADD CONSTRAINT "purchase_sale_allocations_purchase_order_line_id_fkey" FOREIGN KEY ("purchase_order_line_id") REFERENCES "purchase_order_lines"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_sale_order_id_fkey" FOREIGN KEY ("sale_order_id") REFERENCES "sale_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "daily_prices" ADD CONSTRAINT "daily_prices_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "daily_prices" ADD CONSTRAINT "daily_prices_uom_id_fkey" FOREIGN KEY ("uom_id") REFERENCES "uoms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "daily_prices" ADD CONSTRAINT "daily_prices_currency_code_fkey" FOREIGN KEY ("currency_code") REFERENCES "currencies"("code") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "weighbridge_slips" ADD CONSTRAINT "weighbridge_slips_sale_order_id_fkey" FOREIGN KEY ("sale_order_id") REFERENCES "sale_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "weighbridge_slips" ADD CONSTRAINT "weighbridge_slips_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
