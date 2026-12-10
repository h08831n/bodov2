import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export type DecimalInput = string | number | Prisma.Decimal;

/**
 * Parses an input into Prisma.Decimal (backed by decimal.js) without JS floating-point arithmetic.
 */
export function toDecimal(value: DecimalInput, fieldName = 'مقدار'): Prisma.Decimal {
  try {
    const str =
      typeof value === 'number'
        ? String(value)
        : value instanceof Prisma.Decimal
          ? value.toString()
          : value.trim();
    if (!str || !/^-?\d+(\.\d+)?$/.test(str)) {
      throw new Error('Invalid decimal format');
    }
    const dec = new Prisma.Decimal(str);
    if (!dec.isFinite()) {
      throw new Error('Non-finite decimal');
    }
    return dec;
  } catch {
    throw new BadRequestException(`${fieldName} باید یک عدد اعشاری معتبر باشد`);
  }
}

/**
 * Enforces that the number of fractional digits in `amount` does not exceed `currencyDecimals`.
 */
export function assertCurrencyPrecision(
  amount: Prisma.Decimal,
  currencyDecimals: number,
  currencyCode: string,
  fieldName = 'مبلغ',
): void {
  if (amount.isNegative()) {
    throw new BadRequestException(`${fieldName} نمی‌تواند منفی باشد`);
  }
  if (amount.decimalPlaces() > currencyDecimals) {
    throw new BadRequestException(
      `دقت اعشار ${fieldName} برای ارز ${currencyCode} حداکثر ${currencyDecimals} رقم مجاز است`,
    );
  }
}

/**
 * Formats a Prisma.Decimal monetary value as a deterministic decimal string fixed to currency decimals.
 */
export function formatMoney(value: DecimalInput | null | undefined, currencyDecimals = 0): string {
  if (value === null || value === undefined) {
    return new Prisma.Decimal(0).toFixed(currencyDecimals);
  }
  const dec = value instanceof Prisma.Decimal ? value : new Prisma.Decimal(String(value));
  return dec.toFixed(currencyDecimals);
}

/**
 * Formats a nullable Prisma.Decimal weight/quantity cleanly without trailing zero noise.
 */
export function formatDecimalTrimmed(value: DecimalInput | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const dec = value instanceof Prisma.Decimal ? value : new Prisma.Decimal(String(value));
  return dec.toString();
}

export interface CalculatedLineAmounts {
  quantity: Prisma.Decimal;
  unitPrice: Prisma.Decimal;
  taxPercent: Prisma.Decimal;
  lineSubtotal: Prisma.Decimal;
  lineTax: Prisma.Decimal;
  lineTotal: Prisma.Decimal;
}

export function calculateLineAmounts(
  quantityInput: DecimalInput,
  unitPriceInput: DecimalInput,
  taxPercentInput: DecimalInput,
  currencyDecimals: number,
  currencyCode: string,
): CalculatedLineAmounts {
  const quantity = toDecimal(quantityInput, 'مقدار');
  if (quantity.lte(0)) {
    throw new BadRequestException('مقدار ردیف باید بزرگتر از صفر باشد');
  }
  if (quantity.decimalPlaces() > 3) {
    throw new BadRequestException('مقدار ردیف حداکثر ۳ رقم اعشار می‌تواند داشته باشد');
  }

  const unitPrice = toDecimal(unitPriceInput, 'قیمت واحد');
  assertCurrencyPrecision(unitPrice, currencyDecimals, currencyCode, 'قیمت واحد');

  const taxPercent = toDecimal(taxPercentInput ?? 10, 'درصد مالیات');
  if (taxPercent.isNegative() || taxPercent.gt(100)) {
    throw new BadRequestException('درصد مالیات باید بین ۰ تا ۱۰۰ باشد');
  }

  const lineSubtotal = quantity
    .mul(unitPrice)
    .toDecimalPlaces(currencyDecimals, Prisma.Decimal.ROUND_HALF_UP);
  const lineTax = lineSubtotal
    .mul(taxPercent)
    .div(100)
    .toDecimalPlaces(currencyDecimals, Prisma.Decimal.ROUND_HALF_UP);
  const lineTotal = lineSubtotal.plus(lineTax);

  return {
    quantity,
    unitPrice,
    taxPercent,
    lineSubtotal,
    lineTax,
    lineTotal,
  };
}

export function calculateDocumentTotals(
  lines: Array<{
    quantity: DecimalInput;
    unitPrice: DecimalInput;
    taxPercent?: DecimalInput;
  }>,
  freightInput: DecimalInput,
  currencyDecimals: number,
  currencyCode: string,
): {
  calculatedLines: CalculatedLineAmounts[];
  subtotal: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  freightAmount: Prisma.Decimal;
  grandTotal: Prisma.Decimal;
} {
  const freightAmount = toDecimal(freightInput ?? 0, 'کرایه حمل');
  assertCurrencyPrecision(freightAmount, currencyDecimals, currencyCode, 'کرایه حمل');

  let subtotal = new Prisma.Decimal(0);
  let taxAmount = new Prisma.Decimal(0);

  const calculatedLines = lines.map((line) => {
    const calc = calculateLineAmounts(
      line.quantity,
      line.unitPrice,
      line.taxPercent ?? 10,
      currencyDecimals,
      currencyCode,
    );
    subtotal = subtotal.plus(calc.lineSubtotal);
    taxAmount = taxAmount.plus(calc.lineTax);
    return calc;
  });

  const grandTotal = subtotal.plus(taxAmount).plus(freightAmount);

  return {
    calculatedLines,
    subtotal,
    taxAmount,
    freightAmount,
    grandTotal,
  };
}

/**
 * Converts a decimal string amount into Persian words using BigInt integer chunks (no JS float precision loss),
 * suffixed with the currency's localized name instead of hardcoded Toman.
 */
export function moneyToPersianWords(amountInput: DecimalInput, currencyLabel: string): string {
  const dec =
    amountInput instanceof Prisma.Decimal
      ? amountInput
      : new Prisma.Decimal(String(amountInput || '0'));

  const rounded = dec.toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
  const intStr = rounded.abs().toFixed(0);
  if (intStr === '0') {
    return `صفر ${currencyLabel}`.trim();
  }

  const ones = ['', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه'];
  const teens = [
    'ده',
    'یازده',
    'دوازده',
    'سیزده',
    'چهارده',
    'پانزده',
    'شانزده',
    'هفده',
    'هجده',
    'نوزده',
  ];
  const tens = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود'];
  const hundreds = [
    '',
    'یکصد',
    'دویست',
    'سیصد',
    'چهارصد',
    'پانصد',
    'ششصد',
    'هفتصد',
    'هشتصد',
    'نهصد',
  ];
  const scales = ['', 'هزار', 'میلیون', 'میلیارد', 'تریلیون', 'کوادریلیون'];

  function convertChunk(n: number): string {
    const parts: string[] = [];
    const h = Math.floor(n / 100);
    const rem = n % 100;
    if (h > 0) parts.push(hundreds[h]!);
    if (rem >= 10 && rem < 20) {
      parts.push(teens[rem - 10]!);
    } else {
      const t = Math.floor(rem / 10);
      const o = rem % 10;
      if (t > 0) parts.push(tens[t]!);
      if (o > 0) parts.push(ones[o]!);
    }
    return parts.join(' و ');
  }

  let remaining = BigInt(intStr);
  const chunkWords: string[] = [];
  let scaleIndex = 0;

  while (remaining > 0n) {
    const chunk = Number(remaining % 1000n);
    if (chunk > 0) {
      const chunkWord = convertChunk(chunk);
      const scale = scales[scaleIndex] ?? '';
      chunkWords.unshift(scale ? `${chunkWord} ${scale}` : chunkWord);
    }
    remaining = remaining / 1000n;
    scaleIndex++;
  }

  const prefix = dec.isNegative() ? 'منفی ' : '';
  return `${prefix}${chunkWords.join(' و ')} ${currencyLabel}`.trim();
}
