import { BadRequestException } from '@nestjs/common';
import type { PrismaClient } from '@prisma/client';

export interface ResolvedCurrency {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
}

/**
 * Resolves and validates an active currency from the tenant's `currencies` table,
 * falling back to `company_profile.default_currency_code` (or `'IRT'`).
 */
export async function resolveActiveCurrency(
  prisma: PrismaClient,
  requestedCode?: string | null,
): Promise<ResolvedCurrency> {
  let code = requestedCode?.trim().toUpperCase();

  if (!code) {
    const profile = await prisma.companyProfile.findUnique({
      where: { id: 1 },
      select: { defaultCurrencyCode: true },
    });
    code = profile?.defaultCurrencyCode || 'IRT';
  }

  const currency = await prisma.currency.findUnique({
    where: { code },
    select: { code: true, name: true, symbol: true, decimals: true, isActive: true },
  });

  if (!currency || !currency.isActive) {
    throw new BadRequestException(`ارز "${code}" یافت نشد یا غیرفعال است`);
  }

  return {
    code: currency.code,
    name: currency.name,
    symbol: currency.symbol,
    decimals: currency.decimals,
  };
}
