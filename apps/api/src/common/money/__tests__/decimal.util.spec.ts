import { BadRequestException } from '@nestjs/common';
import {
  assertCurrencyPrecision,
  calculateDocumentTotals,
  calculateLineAmounts,
  formatMoney,
  moneyToPersianWords,
  toDecimal,
} from '../decimal.util';

describe('Decimal Money Utilities (Prisma.Decimal / decimal.js)', () => {
  it('handles classic binary floating-point pitfall 0.1 + 0.2 === "0.30" accurately', () => {
    const { subtotal, taxAmount, grandTotal } = calculateDocumentTotals(
      [
        { quantity: '1', unitPrice: '0.10', taxPercent: '0' },
        { quantity: '1', unitPrice: '0.20', taxPercent: '0' },
      ],
      '0.00',
      2,
      'USD',
    );

    expect(formatMoney(subtotal, 2)).toBe('0.30');
    expect(formatMoney(taxAmount, 2)).toBe('0.00');
    expect(formatMoney(grandTotal, 2)).toBe('0.30');
  });

  it('maintains exact precision for multi-trillion sums above Number.MAX_SAFE_INTEGER', () => {
    const a = '9007199254740993'; // > Number.MAX_SAFE_INTEGER (2^53)
    const b = '9007199254740995';
    const { subtotal, grandTotal } = calculateDocumentTotals(
      [
        { quantity: '1', unitPrice: a, taxPercent: '0' },
        { quantity: '1', unitPrice: b, taxPercent: '0' },
      ],
      '0',
      0,
      'IRT',
    );

    expect(formatMoney(subtotal, 0)).toBe('18014398509481988');
    expect(formatMoney(grandTotal, 0)).toBe('18014398509481988');
  });

  it('rejects excess decimal precision per currency.decimals', () => {
    expect(() => assertCurrencyPrecision(toDecimal('100.5', 'قیمت'), 0, 'IRT', 'قیمت')).toThrow(
      BadRequestException,
    );

    expect(() => assertCurrencyPrecision(toDecimal('10.125', 'قیمت'), 2, 'USD', 'قیمت')).toThrow(
      BadRequestException,
    );

    expect(() =>
      assertCurrencyPrecision(toDecimal('10.12', 'قیمت'), 2, 'USD', 'قیمت'),
    ).not.toThrow();
  });

  it('calculates line subtotal, tax, and total without floating-point drift', () => {
    const line = calculateLineAmounts('19.99', '1.99', '10', 2, 'USD');
    // 19.99 * 1.99 = 39.7801 -> rounds HALF_UP to 39.78
    // 10% tax = 3.978 -> rounds HALF_UP to 3.98
    // total = 43.76
    expect(formatMoney(line.lineSubtotal, 2)).toBe('39.78');
    expect(formatMoney(line.lineTax, 2)).toBe('3.98');
    expect(formatMoney(line.lineTotal, 2)).toBe('43.76');
  });

  it('formats moneyToPersianWords using the supplied currency name', () => {
    expect(moneyToPersianWords('0', 'دلار آمریکا')).toBe('صفر دلار آمریکا');
    expect(moneyToPersianWords('1250000', 'ریال ایران')).toBe(
      'یک میلیون و دویست و پنجاه هزار ریال ایران',
    );
  });
});
