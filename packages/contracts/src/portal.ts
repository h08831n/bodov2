import { z } from 'zod';
import { DecimalStringSchema } from './money.js';
import { SaleOrderStageSchema } from './sales.js';

export const PortalCompanyInfoSchema = z.object({
  name: z.string(),
  phone: z.string().optional(),
  address: z.string().optional(),
});
export type PortalCompanyInfo = z.infer<typeof PortalCompanyInfoSchema>;

export const PortalOrderLineViewSchema = z.object({
  productName: z.string(),
  mill: z.string(),
  uomName: z.string(),
  quantity: DecimalStringSchema,
  unitPrice: DecimalStringSchema,
  taxPercent: DecimalStringSchema,
  totalPrice: DecimalStringSchema,
});
export type PortalOrderLineView = z.infer<typeof PortalOrderLineViewSchema>;

// Strictly minimal customer-facing portal view: zero internal UUIDs or other customer records
export const PortalOrderViewSchema = z.object({
  quotationNo: z.string(),
  orderNo: z.string().nullable().optional(),
  stage: SaleOrderStageSchema,
  customerName: z.string(),
  date: z.string(),
  expiryDate: z.string().nullable().optional(),
  shippingAddress: z.string().nullable().optional(),
  currencyCode: z.string(),
  currencySymbol: z.string(),
  totalWeightKg: DecimalStringSchema.nullable().optional(),
  subtotal: DecimalStringSchema,
  taxAmount: DecimalStringSchema,
  freightAmount: DecimalStringSchema,
  grandTotal: DecimalStringSchema,
  notes: z.string().nullable().optional(),
  lines: z.array(PortalOrderLineViewSchema),
  companyInfo: PortalCompanyInfoSchema,
});
export type PortalOrderView = z.infer<typeof PortalOrderViewSchema>;
