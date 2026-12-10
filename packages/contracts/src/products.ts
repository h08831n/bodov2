import { z } from 'zod';
import {
  CurrencyCodeSchema,
  DecimalStringSchema,
  NonNegativeMoneyInputSchema,
  PositiveQuantityInputSchema,
} from './money.js';

export const ProductCategoryTypeSchema = z.enum([
  'REBAR',
  'BEAM',
  'SHEET',
  'PROFILE',
  'PIPE',
  'WIRE',
  'OTHER',
]);
export type ProductCategoryType = z.infer<typeof ProductCategoryTypeSchema>;

export const ProductTypeSchema = z.enum(['STORABLE', 'CONSUMABLE', 'SERVICE']);
export type ProductType = z.infer<typeof ProductTypeSchema>;

export const InvoicingPolicySchema = z.enum(['ORDERED', 'DELIVERED']);
export type InvoicingPolicy = z.infer<typeof InvoicingPolicySchema>;

export const UomTypeSchema = z.enum(['REFERENCE', 'BIGGER', 'SMALLER']);
export type UomType = z.infer<typeof UomTypeSchema>;

// UoM
export const UomCategorySchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type UomCategory = z.infer<typeof UomCategorySchema>;

export const UomSchema = z.object({
  id: z.string().uuid(),
  categoryId: z.string().uuid(),
  categoryName: z.string().optional(),
  name: z.string().min(1),
  uomType: UomTypeSchema,
  factor: z.string(),
  rounding: z.string(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Uom = z.infer<typeof UomSchema>;

export const UomSummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  categoryId: z.string().uuid(),
  categoryName: z.string().optional(),
});
export type UomSummary = z.infer<typeof UomSummarySchema>;

export const CreateUomInputSchema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().min(1, 'نام واحد الزامی است'),
  uomType: UomTypeSchema.default('REFERENCE'),
  factor: z.number().positive().default(1),
  rounding: z.number().positive().default(0.001),
});
export type CreateUomInput = z.input<typeof CreateUomInputSchema>;

// Product Category (Hierarchical)
export const ProductCategorySchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  parentId: z.string().uuid().nullable().optional(),
  fullPath: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ProductCategory = z.infer<typeof ProductCategorySchema>;

export const CreateProductCategoryInputSchema = z.object({
  name: z.string().min(2, 'نام دسته‌بندی باید حداقل ۲ نویسه باشد'),
  parentId: z.string().uuid().optional(),
});
export type CreateProductCategoryInput = z.input<typeof CreateProductCategoryInputSchema>;

// Attributes & Values (Odoo 17 Matrix)
export const ProductAttributeValueSchema = z.object({
  id: z.string().uuid(),
  attributeId: z.string().uuid(),
  name: z.string().min(1),
  sequence: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ProductAttributeValue = z.infer<typeof ProductAttributeValueSchema>;

export const ProductAttributeSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  displayType: z.string(),
  sequence: z.number(),
  values: z.array(ProductAttributeValueSchema).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ProductAttribute = z.infer<typeof ProductAttributeSchema>;

export const CreateProductAttributeInputSchema = z.object({
  name: z.string().min(2, 'نام ویژگی الزامی است'),
  displayType: z.enum(['radio', 'select', 'color']).default('radio'),
  sequence: z.number().default(0),
  values: z.array(z.string().min(1)).optional(),
});
export type CreateProductAttributeInput = z.input<typeof CreateProductAttributeInputSchema>;

// Supplier Info (Vendor Pricelist)
export const SupplierInfoSchema = z.object({
  id: z.string().uuid(),
  templateId: z.string().uuid().nullable().optional(),
  variantId: z.string().uuid().nullable().optional(),
  vendorId: z.string().uuid(),
  vendorName: z.string(),
  vendorProductCode: z.string().nullable().optional(),
  vendorProductName: z.string().nullable().optional(),
  minQuantity: z.string(),
  currencyCode: z.string(),
  price: DecimalStringSchema,
  leadTimeDays: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type SupplierInfo = z.infer<typeof SupplierInfoSchema>;

export const CreateSupplierInfoInputSchema = z.object({
  templateId: z.string().uuid().optional(),
  variantId: z.string().uuid().optional(),
  vendorId: z.string().uuid('شناسه تأمین‌کننده الزامی است'),
  vendorName: z.string().min(1, 'نام تأمین‌کننده الزامی است'),
  vendorProductCode: z.string().optional(),
  vendorProductName: z.string().optional(),
  minQuantity: PositiveQuantityInputSchema.default('1'),
  currencyCode: CurrencyCodeSchema.optional(),
  price: NonNegativeMoneyInputSchema.default('0'),
  leadTimeDays: z.number().nonnegative().default(1),
});
export type CreateSupplierInfoInput = z.input<typeof CreateSupplierInfoInputSchema>;

// Product Template
export const ProductTemplateSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  type: ProductTypeSchema,
  invoicingPolicy: InvoicingPolicySchema,
  categoryId: z.string().uuid().nullable().optional(),
  categoryName: z.string().optional(),
  defaultCode: z.string().nullable().optional(),
  barcode: z.string().nullable().optional(),
  currencyCode: z.string(),
  salesPrice: DecimalStringSchema,
  costPrice: DecimalStringSchema,
  uomId: z.string().uuid().nullable().optional(),
  uomName: z.string().optional(),
  purchaseUomId: z.string().uuid().nullable().optional(),
  purchaseUomName: z.string().optional(),
  canBeSold: z.boolean(),
  canBePurchased: z.boolean(),
  descriptionSale: z.string().nullable().optional(),
  descriptionPurchase: z.string().nullable().optional(),
  internalNotes: z.string().nullable().optional(),
  weightKg: z.string().nullable().optional(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().optional(),
  variantsCount: z.number().optional(),
});
export type ProductTemplate = z.infer<typeof ProductTemplateSchema>;

export const CreateProductTemplateInputSchema = z.object({
  name: z.string().min(2, 'نام کالا الزامی است'),
  type: ProductTypeSchema.default('STORABLE'),
  invoicingPolicy: InvoicingPolicySchema.default('ORDERED'),
  categoryId: z.string().uuid().optional(),
  defaultCode: z.string().optional(),
  barcode: z.string().optional(),
  currencyCode: CurrencyCodeSchema.optional(),
  salesPrice: NonNegativeMoneyInputSchema.default('0'),
  costPrice: NonNegativeMoneyInputSchema.default('0'),
  uomId: z.string().uuid().optional(),
  purchaseUomId: z.string().uuid().optional(),
  canBeSold: z.boolean().default(true),
  canBePurchased: z.boolean().default(true),
  descriptionSale: z.string().optional(),
  descriptionPurchase: z.string().optional(),
  internalNotes: z.string().optional(),
  weightKg: PositiveQuantityInputSchema.optional(),
});
export type CreateProductTemplateInput = z.input<typeof CreateProductTemplateInputSchema>;

export const UpdateProductTemplateInputSchema = CreateProductTemplateInputSchema.partial();
export type UpdateProductTemplateInput = z.input<typeof UpdateProductTemplateInputSchema>;

// Product Variant (inventory fields removed per H1)
export const ProductSchema = z.object({
  id: z.string().uuid(),
  templateId: z.string().uuid().nullable().optional(),
  code: z.string().min(1),
  name: z.string().min(1),
  category: ProductCategoryTypeSchema,
  mill: z.string(),
  standard: z.string(),
  size: z.string(),
  defaultSalesUomId: z.string().uuid(),
  defaultSalesUom: UomSummarySchema.optional(),
  allowedSalesUomIds: z.array(z.string().uuid()),
  allowedSalesUoms: z.array(UomSummarySchema).optional(),
  currencyCode: z.string(),
  salesPrice: DecimalStringSchema,
  priceExtra: DecimalStringSchema,
  barcode: z.string().nullable().optional(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().optional(),
});
export type Product = z.infer<typeof ProductSchema>;

export const CreateProductInputSchema = z.object({
  templateId: z.string().uuid().optional(),
  code: z.string().min(2, 'کد محصول باید حداقل ۲ نویسه باشد'),
  name: z.string().min(2, 'نام محصول الزامی است'),
  category: ProductCategoryTypeSchema.default('REBAR'),
  mill: z.string().default(''),
  standard: z.string().default('A3'),
  size: z.string().default(''),
  defaultSalesUomId: z.string().uuid('واحد فروش پیش‌فرض الزامی است'),
  allowedSalesUomIds: z.array(z.string().uuid()).min(1).optional(),
  currencyCode: CurrencyCodeSchema.optional(),
  salesPrice: NonNegativeMoneyInputSchema.default('0'),
  priceExtra: NonNegativeMoneyInputSchema.default('0'),
  barcode: z.string().optional(),
});
export type CreateProductInput = z.input<typeof CreateProductInputSchema>;

export const UpdateProductInputSchema = CreateProductInputSchema.partial();
export type UpdateProductInput = z.input<typeof UpdateProductInputSchema>;

export const ProductListQuerySchema = z.object({
  category: ProductCategoryTypeSchema.optional(),
  mill: z.string().optional(),
  search: z.string().optional(),
  templateId: z.string().uuid().optional(),
  limit: z.coerce.number().min(1).max(100).default(50),
  cursor: z.string().optional(),
});
export type ProductListQuery = z.infer<typeof ProductListQuerySchema>;
