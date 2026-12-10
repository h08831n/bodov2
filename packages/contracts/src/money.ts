import { z } from 'zod';

const NON_NEGATIVE_MONEY_REGEX = /^\d+(\.\d{1,4})?$/;
const NON_NEGATIVE_QTY_REGEX = /^\d+(\.\d{1,3})?$/;

export const DecimalStringSchema = z.string();

export const CurrencyCodeSchema = z
  .string()
  .trim()
  .min(3, 'کد ارز نامعتبر است')
  .max(10, 'کد ارز نامعتبر است')
  .transform((v) => v.toUpperCase());

export const NonNegativeMoneyInputSchema = z
  .union([
    z
      .string()
      .trim()
      .regex(NON_NEGATIVE_MONEY_REGEX, 'فرمت مبلغ نامعتبر است (حداکثر ۴ رقم اعشار مجاز است)'),
    z.number().finite('مبلغ باید عدد معتبر باشد').nonnegative('مبلغ نمی‌تواند منفی باشد'),
  ])
  .transform((v) => String(v))
  .refine((s) => NON_NEGATIVE_MONEY_REGEX.test(s), 'حداکثر ۴ رقم اعشار مجاز است');

export const PositiveMoneyInputSchema = NonNegativeMoneyInputSchema.refine(
  (s) => Number(s) > 0,
  'مبلغ باید بزرگتر از صفر باشد',
);

export const PositiveQuantityInputSchema = z
  .union([
    z
      .string()
      .trim()
      .regex(NON_NEGATIVE_QTY_REGEX, 'فرمت مقدار نامعتبر است (حداکثر ۳ رقم اعشار مجاز است)'),
    z.number().finite('مقدار باید عدد معتبر باشد').positive('مقدار باید بزرگتر از صفر باشد'),
  ])
  .transform((v) => String(v))
  .refine(
    (s) => NON_NEGATIVE_QTY_REGEX.test(s) && !/^0+(\.0+)?$/.test(s),
    'مقدار باید بزرگتر از صفر باشد (حداکثر ۳ رقم اعشار)',
  );

export const NonNegativeWeightInputSchema = z
  .union([
    z.string().trim().regex(NON_NEGATIVE_QTY_REGEX, 'فرمت وزن نامعتبر است (حداکثر ۳ رقم اعشار)'),
    z.number().finite().nonnegative('وزن نمی‌تواند منفی باشد'),
  ])
  .transform((v) => String(v))
  .refine((s) => NON_NEGATIVE_QTY_REGEX.test(s), 'حداکثر ۳ رقم اعشار مجاز است');
