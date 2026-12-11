import { Injectable, BadRequestException } from '@nestjs/common';
import { Prisma, DailyPrice } from '@prisma/client';
import { newId } from '@bodo/utils';
import { TenantPrismaService, TenantTransactionService } from '../../infra/tenancy';
import {
  BatchCreateDailyPriceInput,
  CopyYesterdayPricesInput,
  DailyPriceListQuery,
} from '@bodo/contracts';
import {
  assertCurrencyPrecision,
  formatMoney,
  resolveActiveCurrency,
  toDecimal,
} from '../../common/money';

type DailyPriceWithRelations = DailyPrice & {
  uom?: { id: string; name: string } | null;
  currency?: { code: string; symbol: string; decimals: number } | null;
};

@Injectable()
export class PricingService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly txService: TenantTransactionService,
  ) {}

  private get prisma() {
    return this.tenantPrisma.client;
  }

  async batchCreate(data: BatchCreateDailyPriceInput) {
    return this.txService.run(async () => {
      const dateObj = new Date(data.date);
      const createdItems: DailyPriceWithRelations[] = [];

      for (const item of data.prices) {
        const currency = await resolveActiveCurrency(this.prisma, item.currencyCode);
        const uom = await this.prisma.uom.findFirst({
          where: { id: item.uomId, isActive: true },
        });
        if (!uom) {
          throw new BadRequestException('واحد اندازه‌گیری انتخاب‌شده یافت نشد یا غیرفعال است');
        }

        const currentPrice = toDecimal(item.price, 'قیمت روزانه');
        assertCurrencyPrecision(currentPrice, currency.decimals, currency.code, 'قیمت روزانه');

        // Look up previous price in the same currency & UoM for change calculation
        const prev = await this.prisma.dailyPrice.findFirst({
          where: {
            productName: item.productName,
            mill: item.mill ?? '',
            size: item.size ?? '',
            uomId: uom.id,
            currencyCode: currency.code,
            date: { lt: dateObj },
          },
          orderBy: { date: 'desc' },
        });

        const prevPrice = prev ? prev.price : null;
        const priceChange = prevPrice !== null ? currentPrice.minus(prevPrice) : null;

        const created = await this.prisma.dailyPrice.create({
          data: {
            id: newId(),
            date: dateObj,
            productId: item.productId ?? null,
            productName: item.productName,
            category: item.category ?? 'REBAR',
            mill: item.mill ?? '',
            size: item.size ?? '',
            standard: item.standard ?? '',
            uomId: uom.id,
            currencyCode: currency.code,
            price: currentPrice,
            prevPrice,
            priceChange,
            published: item.published ?? true,
            notes: item.notes ?? null,
          },
          include: {
            uom: { select: { id: true, name: true } },
            currency: { select: { code: true, symbol: true, decimals: true } },
          },
        });

        createdItems.push(created);
      }

      return createdItems.map((item) => this.formatPrice(item));
    });
  }

  async copyYesterdayPrices(data: CopyYesterdayPricesInput) {
    return this.txService.run(async () => {
      const targetDateObj = new Date(data.targetDate);

      let sourceDateObj: Date;
      if (data.sourceDate) {
        sourceDateObj = new Date(data.sourceDate);
      } else {
        const latest = await this.prisma.dailyPrice.findFirst({
          where: { date: { lt: targetDateObj } },
          orderBy: { date: 'desc' },
        });

        if (!latest) {
          throw new BadRequestException('هیچ قیمتی در روزهای گذشته برای کپی یافت نشد');
        }
        sourceDateObj = latest.date;
      }

      const sourcePrices = await this.prisma.dailyPrice.findMany({
        where: { date: sourceDateObj },
      });

      if (sourcePrices.length === 0) {
        throw new BadRequestException('هیچ قیمتی در تاریخ مبدأ یافت نشد');
      }

      const createdItems: DailyPriceWithRelations[] = [];

      for (const src of sourcePrices) {
        const created = await this.prisma.dailyPrice.create({
          data: {
            id: newId(),
            date: targetDateObj,
            productId: src.productId,
            productName: src.productName,
            category: src.category,
            mill: src.mill,
            size: src.size,
            standard: src.standard,
            uomId: src.uomId,
            currencyCode: src.currencyCode,
            price: src.price,
            prevPrice: src.price,
            priceChange: new Prisma.Decimal(0),
            published: src.published,
            notes: src.notes,
          },
          include: {
            uom: { select: { id: true, name: true } },
            currency: { select: { code: true, symbol: true, decimals: true } },
          },
        });
        createdItems.push(created);
      }

      return createdItems.map((item) => this.formatPrice(item));
    });
  }

  async findAll(query: DailyPriceListQuery) {
    const where: Prisma.DailyPriceWhereInput = {};

    if (query.date) {
      where.date = new Date(query.date);
    } else {
      const latest = await this.prisma.dailyPrice.findFirst({
        orderBy: { date: 'desc' },
      });
      if (latest) {
        where.date = latest.date;
      }
    }

    if (query.category) {
      where.category = query.category;
    }

    if (query.currencyCode) {
      where.currencyCode = query.currencyCode;
    }

    if (query.mill?.trim()) {
      where.mill = { contains: query.mill.trim(), mode: 'insensitive' };
    }

    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { productName: { contains: s, mode: 'insensitive' } },
        { mill: { contains: s, mode: 'insensitive' } },
        { size: { contains: s, mode: 'insensitive' } },
      ];
    }

    const items = await this.prisma.dailyPrice.findMany({
      where,
      orderBy: [{ category: 'asc' }, { mill: 'asc' }, { size: 'asc' }],
      take: query.limit ?? 100,
      include: {
        uom: { select: { id: true, name: true } },
        currency: { select: { code: true, symbol: true, decimals: true } },
      },
    });

    return items.map((item) => this.formatPrice(item));
  }

  async getPriceHistory(productName: string, mill?: string, currencyCode?: string, limit = 30) {
    const where: Prisma.DailyPriceWhereInput = {
      productName,
    };

    if (mill) {
      where.mill = mill;
    }
    if (currencyCode) {
      where.currencyCode = currencyCode.toUpperCase();
    }

    const items = await this.prisma.dailyPrice.findMany({
      where,
      orderBy: { date: 'asc' },
      take: limit,
      include: {
        uom: { select: { id: true, name: true } },
        currency: { select: { code: true, symbol: true, decimals: true } },
      },
    });

    return items.map((item) => this.formatPrice(item));
  }

  private formatPrice(p: DailyPriceWithRelations) {
    const dateStr = p.date instanceof Date ? p.date.toISOString().split('T')[0] : String(p.date);
    const decimals = p.currency?.decimals ?? 0;

    return {
      id: p.id,
      date: dateStr ?? '',
      productId: p.productId,
      productName: p.productName,
      category: p.category,
      mill: p.mill,
      size: p.size,
      standard: p.standard,
      uomId: p.uomId,
      uomName: p.uom?.name,
      currencyCode: p.currencyCode,
      currencySymbol: p.currency?.symbol,
      price: formatMoney(p.price, decimals),
      prevPrice: p.prevPrice !== null ? formatMoney(p.prevPrice, decimals) : null,
      priceChange: p.priceChange !== null ? formatMoney(p.priceChange, decimals) : null,
      published: p.published,
      announcedAt:
        p.announcedAt instanceof Date ? p.announcedAt.toISOString() : String(p.announcedAt),
      notes: p.notes,
      createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
      updatedAt: p.updatedAt instanceof Date ? p.updatedAt.toISOString() : p.updatedAt,
    };
  }
}
