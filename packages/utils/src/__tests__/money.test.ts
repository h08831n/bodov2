import { describe, it, expect } from 'vitest';
import { formatMoney } from '../money.js';

describe('formatMoney (decimal string formatter without float conversion)', () => {
  it('formats zero-decimal IRT and IRR values with thousands separators', () => {
    expect(formatMoney('1150000', 'IRT')).toBe('1,150,000 تومان');
    expect(formatMoney('28500', 'IRR')).toBe('28,500 ریال');
    expect(formatMoney('0', 'IRT')).toBe('0 تومان');
  });

  it('preserves exact decimals for USD and EUR without float drift', () => {
    expect(formatMoney('0.30', 'USD')).toBe('0.30 USD');
    expect(formatMoney('12345.6', 'EUR')).toBe('12,345.60 EUR');
    expect(formatMoney('99', 'USD')).toBe('99.00 USD');
  });

  it('preserves precision beyond Number.MAX_SAFE_INTEGER', () => {
    expect(formatMoney('999999999999999999', 'IRR')).toBe('999,999,999,999,999,999 ریال');
  });

  it('formats negative values and unknown currencies cleanly', () => {
    expect(formatMoney('-4500', 'IRT')).toBe('-4,500 تومان');
    expect(formatMoney('-0.00', 'USD')).toBe('0.00 USD');
    expect(formatMoney('1500', 'AED')).toBe('1,500 AED');
    expect(formatMoney('42000')).toBe('42,000');
  });
});
