import { z } from 'zod';
import {
  CurrencyCodeSchema,
  DecimalStringSchema,
  NonNegativeMoneyInputSchema,
  NonNegativeWeightInputSchema,
  PositiveQuantityInputSchema,
} from './money.js';

export const SaleOrderStageSchema = z.enum(['DRAFT', 'SENT', 'CONFIRMED', 'LOST', 'CANCELLED']);
export type SaleOrderStage = z.infer<typeof SaleOrderStageSchema>;

export const SaleOrderLineSchema = z.object({
  id: z.string().uuid(),
  orderId: z.string().uuid(),
  productId: z.string().uuid().nullable().optional(),
  productName: z.string(),
  mill: z.string(),
  uomId: z.string().uuid(),
  uomName: z.string().optional(),
  quantity: DecimalStringSchema,
  unitPrice: DecimalStringSchema,
  taxPercent: DecimalStringSchema,
  totalPrice: DecimalStringSchema,
  weightKg: DecimalStringSchema.nullable().optional(),
  allocatedQuantity: DecimalStringSchema.optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type SaleOrderLine = z.infer<typeof SaleOrderLineSchema>;

export const CreateSaleOrderLineInputSchema = z.object({
  productId: z.string().uuid().optional(),
  productName: z.string().min(1, 'شرح کالا الزامی است'),
  mill: z.string().default(''),
  uomId: z.string().uuid('شناسه واحد اندازه‌گیری الزامی است'),
  quantity: PositiveQuantityInputSchema,
  unitPrice: NonNegativeMoneyInputSchema,
  taxPercent: z.number().min(0).max(100).default(10),
  weightKg: NonNegativeWeightInputSchema.nullable().optional(),
});
export type CreateSaleOrderLineInput = z.input<typeof CreateSaleOrderLineInputSchema>;

export const SaleOrderSchema = z.object({
  id: z.string().uuid(),
  quotationNo: z.string(),
  orderNo: z.string().nullable().optional(),
  customerId: z.string().uuid(),
  customerName: z.string(),
  stage: SaleOrderStageSchema,
  date: z.string(),
  expiryDate: z.string().nullable().optional(),
  salespersonId: z.string().uuid().nullable().optional(),
  salespersonName: z.string().nullable().optional(),
  currencyCode: z.string(),
  currencySymbol: z.string().optional(),
  subtotal: DecimalStringSchema,
  taxAmount: DecimalStringSchema,
  freightAmount: DecimalStringSchema,
  grandTotal: DecimalStringSchema,
  totalWeightKg: DecimalStringSchema.nullable().optional(),
  shippingAddress: z.string().nullable().optional(),
  hasPortalLink: z.boolean().optional(),
  lostReasonId: z.string().uuid().nullable().optional(),
  lostNotes: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  lines: z.array(SaleOrderLineSchema).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().optional(),
});
export type SaleOrder = z.infer<typeof SaleOrderSchema>;

export const CreateSaleOrderInputSchema = z.object({
  customerId: z.string().uuid('شناسه مشتری الزامی است'),
  customerName: z.string().min(1, 'نام مشتری الزامی است'),
  currencyCode: CurrencyCodeSchema.optional(),
  expiryDate: z.string().datetime().optional(),
  freightAmount: NonNegativeMoneyInputSchema.optional().default('0'),
  totalWeightKg: NonNegativeWeightInputSchema.nullable().optional(),
  shippingAddress: z.string().optional(),
  notes: z.string().optional(),
  lines: z
    .array(CreateSaleOrderLineInputSchema)
    .min(1, 'پیش‌فاکتور باید حداقل یک خط کالا داشته باشد'),
});
export type CreateSaleOrderInput = z.input<typeof CreateSaleOrderInputSchema>;

export const UpdateSaleOrderInputSchema = z.object({
  currencyCode: CurrencyCodeSchema.optional(),
  expiryDate: z.string().datetime().optional(),
  freightAmount: NonNegativeMoneyInputSchema.optional(),
  totalWeightKg: NonNegativeWeightInputSchema.nullable().optional(),
  shippingAddress: z.string().optional(),
  notes: z.string().optional(),
  lines: z.array(CreateSaleOrderLineInputSchema).optional(),
});
export type UpdateSaleOrderInput = z.input<typeof UpdateSaleOrderInputSchema>;

export const TransitionStageInputSchema = z.object({
  stage: SaleOrderStageSchema,
  lostReasonId: z.string().uuid().optional(),
  lostNotes: z.string().optional(),
});
export type TransitionStageInput = z.infer<typeof TransitionStageInputSchema>;

export const SaleOrderListQuerySchema = z.object({
  stage: SaleOrderStageSchema.optional(),
  customerId: z.string().uuid().optional(),
  currencyCode: CurrencyCodeSchema.optional(),
  search: z.string().optional(),
  limit: z.coerce.number().min(1).max(100).default(50),
  cursor: z.string().optional(),
});
export type SaleOrderListQuery = z.infer<typeof SaleOrderListQuerySchema>;

export const CreatePortalLinkInputSchema = z.object({
  expiresInHours: z.number().int().min(1).max(720).default(168),
});
export type CreatePortalLinkInput = z.input<typeof CreatePortalLinkInputSchema>;

export const PortalLinkCreatedSchema = z.object({
  token: z.string(),
  expiresAt: z.string(),
});
export type PortalLinkCreated = z.infer<typeof PortalLinkCreatedSchema>;

export const SalesCurrencyReportItemSchema = z.object({
  currencyCode: z.string(),
  currencyName: z.string(),
  currencySymbol: z.string(),
  orderCount: z.number(),
  subtotal: DecimalStringSchema,
  taxAmount: DecimalStringSchema,
  freightAmount: DecimalStringSchema,
  grandTotal: DecimalStringSchema,
});
export type SalesCurrencyReportItem = z.infer<typeof SalesCurrencyReportItemSchema>;
