-- Sync column defaults between migrations 0003-0009 and schema.prisma

ALTER TABLE "contacts" ALTER COLUMN "updated_at" DROP DEFAULT;

ALTER TABLE "product_attribute_values" ALTER COLUMN "updated_at" DROP DEFAULT;

ALTER TABLE "product_attributes" ALTER COLUMN "updated_at" DROP DEFAULT;

ALTER TABLE "product_categories" ALTER COLUMN "updated_at" DROP DEFAULT;

ALTER TABLE "product_supplier_info" ALTER COLUMN "updated_at" DROP DEFAULT;

ALTER TABLE "product_templates" ALTER COLUMN "updated_at" DROP DEFAULT;

ALTER TABLE "products"
  ALTER COLUMN "mill" SET DEFAULT '',
  ALTER COLUMN "standard" SET DEFAULT '',
  ALTER COLUMN "size" SET DEFAULT '',
  ALTER COLUMN "updated_at" DROP DEFAULT;

ALTER TABLE "sale_order_lines" ALTER COLUMN "updated_at" DROP DEFAULT;

ALTER TABLE "sale_orders"
  ALTER COLUMN "updated_at" DROP DEFAULT,
  ALTER COLUMN "portal_token" SET DEFAULT gen_random_uuid();

ALTER TABLE "uom_categories" ALTER COLUMN "updated_at" DROP DEFAULT;

ALTER TABLE "uoms" ALTER COLUMN "updated_at" DROP DEFAULT;

ALTER TABLE "weighbridge_slips" ALTER COLUMN "updated_at" DROP DEFAULT;
