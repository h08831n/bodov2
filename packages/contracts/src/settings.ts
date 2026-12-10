import { z } from 'zod';
import { CurrencyCodeSchema, DecimalStringSchema } from './money.js';

export const CompanySettingsSchema = z.object({
  id: z.number().default(1),
  name: z.string(),
  legalName: z.string().nullable().optional(),
  nationalId: z.string().nullable().optional(),
  registrationNo: z.string().nullable().optional(),
  economicCode: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  website: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  postalCode: z.string().nullable().optional(),
  bankName: z.string().nullable().optional(),
  accountNumber: z.string().nullable().optional(),
  iban: z.string().nullable().optional(),
  defaultCurrencyCode: z.string().default('IRT'),
  defaultTaxRate: z.number().min(0).max(100).default(10),
  defaultQuoteValidityDays: z.number().min(1).max(365).default(1),
  termsAndConditions: z.string().nullable().optional(),
  logoFileId: z.string().uuid().nullable().optional(),
  updatedAt: z.string(),
});
export type CompanySettings = z.infer<typeof CompanySettingsSchema>;

export const UpdateCompanySettingsInputSchema = z.object({
  name: z.string().min(1, 'نام شرکت الزامی است').optional(),
  legalName: z.string().optional(),
  nationalId: z.string().optional(),
  registrationNo: z.string().optional(),
  economicCode: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email('فرمت ایمیل نامعتبر است').optional().or(z.literal('')),
  website: z.string().optional(),
  address: z.string().optional(),
  postalCode: z.string().optional(),
  bankName: z.string().optional(),
  accountNumber: z.string().optional(),
  iban: z.string().optional(),
  defaultCurrencyCode: CurrencyCodeSchema.optional(),
  defaultTaxRate: z.number().min(0, 'درصد مالیات نمی‌تواند منفی باشد').max(100).optional(),
  defaultQuoteValidityDays: z.number().min(1, 'حداقل اعتبار ۱ روز است').optional(),
  termsAndConditions: z.string().optional(),
});
export type UpdateCompanySettingsInput = z.input<typeof UpdateCompanySettingsInputSchema>;

// Official Invoice Structure (فاکتور رسمی استاندارد دارایی - ماده ۱۶۹ مکرر)
export const OfficialInvoicePartySchema = z.object({
  name: z.string(),
  legalName: z.string().optional(),
  economicCode: z.string().optional(),
  nationalId: z.string().optional(),
  registrationNo: z.string().optional(),
  postalCode: z.string().optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
  bankName: z.string().optional(),
  accountNumber: z.string().optional(),
  iban: z.string().optional(),
});
export type OfficialInvoiceParty = z.infer<typeof OfficialInvoicePartySchema>;

export const OfficialInvoiceLineSchema = z.object({
  rowNo: z.number(),
  code: z.string().optional(),
  description: z.string(),
  mill: z.string().optional(),
  unit: z.string(),
  quantity: DecimalStringSchema,
  unitPrice: DecimalStringSchema,
  subtotal: DecimalStringSchema,
  discount: DecimalStringSchema,
  subtotalAfterDiscount: DecimalStringSchema,
  taxPercent: DecimalStringSchema,
  taxAmount: DecimalStringSchema,
  totalPrice: DecimalStringSchema,
});
export type OfficialInvoiceLine = z.infer<typeof OfficialInvoiceLineSchema>;

export const OfficialInvoiceTotalsSchema = z.object({
  currencyCode: z.string(),
  currencyName: z.string(),
  currencySymbol: z.string(),
  totalQuantity: DecimalStringSchema,
  totalWeightKg: DecimalStringSchema.nullable(),
  subtotal: DecimalStringSchema,
  discount: DecimalStringSchema,
  subtotalAfterDiscount: DecimalStringSchema,
  taxAmount: DecimalStringSchema,
  freightAmount: DecimalStringSchema,
  grandTotal: DecimalStringSchema,
  grandTotalWords: z.string(),
});
export type OfficialInvoiceTotals = z.infer<typeof OfficialInvoiceTotalsSchema>;

export const OfficialInvoiceViewSchema = z.object({
  invoiceNumber: z.string(),
  quotationNo: z.string(),
  currencyCode: z.string(),
  currencyName: z.string(),
  currencySymbol: z.string(),
  date: z.string(),
  expiryDate: z.string().nullable().optional(),
  seller: OfficialInvoicePartySchema,
  buyer: OfficialInvoicePartySchema,
  lines: z.array(OfficialInvoiceLineSchema),
  totals: OfficialInvoiceTotalsSchema,
  shippingAddress: z.string().nullable().optional(),
  termsAndConditions: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});
export type OfficialInvoiceView = z.infer<typeof OfficialInvoiceViewSchema>;

export const CreateInvoiceShareLinkInputSchema = z.object({
  expiresInHours: z.number().int().min(1).max(720).default(72),
});
export type CreateInvoiceShareLinkInput = z.input<typeof CreateInvoiceShareLinkInputSchema>;

export const InvoiceShareLinkCreatedSchema = z.object({
  id: z.string().uuid(),
  token: z.string(),
  expiresAt: z.string(),
  createdAt: z.string(),
});
export type InvoiceShareLinkCreated = z.infer<typeof InvoiceShareLinkCreatedSchema>;

export const InvoiceShareLinkSummarySchema = z.object({
  id: z.string().uuid(),
  expiresAt: z.string(),
  revokedAt: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type InvoiceShareLinkSummary = z.infer<typeof InvoiceShareLinkSummarySchema>;
