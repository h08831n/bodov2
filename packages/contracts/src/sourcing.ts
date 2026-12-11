import { z } from 'zod';
import {
  CurrencyCodeSchema,
  DecimalStringSchema,
  NonNegativeMoneyInputSchema,
  PositiveQuantityInputSchema,
} from './money.js';
import { PurchaseOrderSchema } from './purchases.js';

export const SourcingInquiryLineSchema = z.object({
  id: z.string().uuid(),
  inquiryId: z.string().uuid(),
  productId: z.string().uuid().nullable().optional(),
  productName: z.string(),
  mill: z.string(),
  uomId: z.string().uuid(),
  uomName: z.string().optional(),
  quantity: DecimalStringSchema,
  targetPrice: DecimalStringSchema.nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type SourcingInquiryLine = z.infer<typeof SourcingInquiryLineSchema>;

export const CreateSourcingInquiryLineInputSchema = z.object({
  productId: z.string().uuid().optional(),
  productName: z.string().min(1, 'نام کالا الزامی است'),
  mill: z.string().default(''),
  uomId: z.string().uuid('شناسه واحد اندازه‌گیری الزامی است'),
  quantity: PositiveQuantityInputSchema,
  targetPrice: NonNegativeMoneyInputSchema.optional(),
});
export type CreateSourcingInquiryLineInput = z.input<typeof CreateSourcingInquiryLineInputSchema>;

export const SourcingInquirySchema = z.object({
  id: z.string().uuid(),
  inquiryNo: z.string(),
  title: z.string(),
  stage: z.string(),
  saleOrderId: z.string().uuid().nullable().optional(),
  currencyCode: z.string(),
  notes: z.string().nullable().optional(),
  lines: z.array(SourcingInquiryLineSchema).optional(),
  orders: z.array(PurchaseOrderSchema).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().optional(),
});
export type SourcingInquiry = z.infer<typeof SourcingInquirySchema>;

export const CreateSourcingInquiryInputSchema = z.object({
  title: z.string().min(1, 'عنوان استعلام الزامی است'),
  saleOrderId: z.string().uuid().optional(),
  currencyCode: CurrencyCodeSchema.optional(),
  notes: z.string().optional(),
  lines: z
    .array(CreateSourcingInquiryLineInputSchema)
    .min(1, 'استعلام باید حداقل شامل یک ردیف باشد'),
});
export type CreateSourcingInquiryInput = z.input<typeof CreateSourcingInquiryInputSchema>;

export const SourcingInquiryListQuerySchema = z.object({
  stage: z.string().optional(),
  currencyCode: CurrencyCodeSchema.optional(),
  search: z.string().optional(),
  limit: z.coerce.number().min(1).max(100).default(50),
});
export type SourcingInquiryListQuery = z.infer<typeof SourcingInquiryListQuerySchema>;
