const CURRENCY_META: Record<string, { label: string; decimals: number }> = {
  IRR: { label: 'ریال', decimals: 0 },
  IRT: { label: 'تومان', decimals: 0 },
  USD: { label: 'USD', decimals: 2 },
  EUR: { label: 'EUR', decimals: 2 },
};

/**
 * Formats a decimal amount string without converting it to floating-point numbers.
 * Preserves arbitrary integer precision and exact decimal digits from the server.
 */
export function formatMoney(amount: string | null | undefined, currencyCode?: string): string {
  const raw = (amount ?? '0').trim();
  const normalized = raw.length > 0 ? raw : '0';

  const match = /^([+-])?(\d+)(?:\.(\d+))?$/.exec(normalized);
  if (!match) {
    return currencyCode ? `${normalized} ${resolveCurrencyLabel(currencyCode)}` : normalized;
  }

  const sign = match[1] === '-' ? '-' : '';
  const rawInt = match[2] ?? '0';
  const rawFrac = match[3];

  const strippedInt = rawInt.replace(/^0+(?=\d)/, '');
  const groupedInt = strippedInt.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  const code = currencyCode?.trim().toUpperCase();
  const meta = code ? CURRENCY_META[code] : undefined;

  let fracPart = '';
  if (rawFrac !== undefined) {
    if (meta && meta.decimals === 0 && /^0+$/.test(rawFrac)) {
      fracPart = '';
    } else if (meta && meta.decimals > 0) {
      fracPart = rawFrac.length < meta.decimals ? rawFrac.padEnd(meta.decimals, '0') : rawFrac;
    } else {
      fracPart = rawFrac;
    }
  } else if (meta && meta.decimals > 0) {
    fracPart = '0'.repeat(meta.decimals);
  }

  const isZero = strippedInt === '0' && (!fracPart || /^0+$/.test(fracPart));
  const formattedNumber = `${isZero ? '' : sign}${groupedInt}${fracPart ? `.${fracPart}` : ''}`;

  if (!code) {
    return formattedNumber;
  }

  return `${formattedNumber} ${resolveCurrencyLabel(code)}`;
}

export function resolveCurrencyLabel(currencyCode: string): string {
  const code = currencyCode.trim().toUpperCase();
  return CURRENCY_META[code]?.label ?? code;
}
