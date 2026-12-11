import { PricingService } from '../pricing.service';
import { TenantPrismaService, TenantTransactionService } from '../../../infra/tenancy';
import { Prisma } from '@prisma/client';

describe('PricingService', () => {
  let service: PricingService;
  let mockPrisma: {
    dailyPrice: {
      create: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
    };
    uom: {
      findFirst: jest.Mock;
    };
    companyProfile: {
      findUnique: jest.Mock;
    };
    currency: {
      findUnique: jest.Mock;
    };
  };
  let mockTenantPrisma: TenantPrismaService;
  let mockTxService: TenantTransactionService;

  beforeEach(() => {
    mockPrisma = {
      dailyPrice: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
      },
      uom: {
        findFirst: jest.fn().mockResolvedValue({ id: 'uom-kg', name: 'کیلوگرم', isActive: true }),
      },
      companyProfile: {
        findUnique: jest.fn().mockResolvedValue({ defaultCurrencyCode: 'IRT' }),
      },
      currency: {
        findUnique: jest.fn().mockResolvedValue({
          code: 'IRT',
          name: 'تومان ایران',
          symbol: 'تومان',
          decimals: 0,
          isActive: true,
        }),
      },
    };

    mockTenantPrisma = {
      client: mockPrisma,
    } as unknown as TenantPrismaService;

    mockTxService = {
      run: jest.fn(async (cb) => cb()),
    } as unknown as TenantTransactionService;

    service = new PricingService(mockTenantPrisma, mockTxService);
  });

  describe('batchCreate', () => {
    it('creates daily prices with UoM & currency and calculates Decimal delta against previous price', async () => {
      mockPrisma.dailyPrice.findFirst.mockResolvedValue({
        id: 'old-1',
        productName: 'میلگرد ۱۴',
        mill: 'ذوب آهن',
        size: '14',
        uomId: 'uom-kg',
        currencyCode: 'IRT',
        price: new Prisma.Decimal(25000),
      });

      mockPrisma.dailyPrice.create.mockResolvedValue({
        id: 'p-1',
        date: new Date('2026-11-23'),
        productId: null,
        productName: 'میلگرد ۱۴',
        category: 'REBAR',
        mill: 'ذوب آهن',
        size: '14',
        standard: 'A3',
        uomId: 'uom-kg',
        uom: { id: 'uom-kg', name: 'کیلوگرم' },
        currencyCode: 'IRT',
        currency: { code: 'IRT', symbol: 'تومان', decimals: 0 },
        price: new Prisma.Decimal(25500),
        prevPrice: new Prisma.Decimal(25000),
        priceChange: new Prisma.Decimal(500),
        published: true,
        announcedAt: new Date(),
        notes: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const res = await service.batchCreate({
        date: '2026-11-23',
        prices: [
          {
            productName: 'میلگرد ۱۴',
            category: 'REBAR',
            mill: 'ذوب آهن',
            size: '14',
            standard: 'A3',
            uomId: 'uom-kg',
            currencyCode: 'IRT',
            price: '25500',
          },
        ],
      });

      expect(res).toHaveLength(1);
      expect(res[0]!.price).toBe('25500');
      expect(res[0]!.prevPrice).toBe('25000');
      expect(res[0]!.priceChange).toBe('500');
      expect(res[0]!.currencyCode).toBe('IRT');
    });
  });

  describe('copyYesterdayPrices', () => {
    it('copies prices from source date with 0 delta', async () => {
      mockPrisma.dailyPrice.findMany.mockResolvedValue([
        {
          id: 'src-1',
          productId: null,
          productName: 'تیرآهن ۱۶',
          category: 'BEAM',
          mill: 'ذوب آهن',
          size: '16',
          standard: 'IPE',
          uomId: 'uom-branch',
          currencyCode: 'IRT',
          price: new Prisma.Decimal(4500000),
          published: true,
          notes: null,
        },
      ]);

      mockPrisma.dailyPrice.create.mockResolvedValue({
        id: 'new-1',
        date: new Date('2026-11-24'),
        productId: null,
        productName: 'تیرآهن ۱۶',
        category: 'BEAM',
        mill: 'ذوب آهن',
        size: '16',
        standard: 'IPE',
        uomId: 'uom-branch',
        uom: { id: 'uom-branch', name: 'شاخه' },
        currencyCode: 'IRT',
        currency: { code: 'IRT', symbol: 'تومان', decimals: 0 },
        price: new Prisma.Decimal(4500000),
        prevPrice: new Prisma.Decimal(4500000),
        priceChange: new Prisma.Decimal(0),
        published: true,
        announcedAt: new Date(),
        notes: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const res = await service.copyYesterdayPrices({
        targetDate: '2026-11-24',
        sourceDate: '2026-11-23',
      });

      expect(res).toHaveLength(1);
      expect(res[0]!.priceChange).toBe('0');
      expect(res[0]!.price).toBe('4500000');
    });
  });

  describe('findAll', () => {
    it('queries daily prices with category and mill filters', async () => {
      mockPrisma.dailyPrice.findFirst.mockResolvedValue({
        date: new Date('2026-11-23'),
      });

      mockPrisma.dailyPrice.findMany.mockResolvedValue([
        {
          id: 'p-1',
          date: new Date('2026-11-23'),
          productId: null,
          productName: 'میلگرد ۱۴',
          category: 'REBAR',
          mill: 'ذوب آهن',
          size: '14',
          standard: 'A3',
          uomId: 'uom-kg',
          uom: { id: 'uom-kg', name: 'کیلوگرم' },
          currencyCode: 'IRT',
          currency: { code: 'IRT', symbol: 'تومان', decimals: 0 },
          price: new Prisma.Decimal(26000),
          prevPrice: new Prisma.Decimal(26000),
          priceChange: new Prisma.Decimal(0),
          published: true,
          announcedAt: new Date(),
          notes: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ]);

      const res = await service.findAll({ category: 'REBAR', mill: 'ذوب آهن' });
      expect(res).toHaveLength(1);
      expect(mockPrisma.dailyPrice.findMany).toHaveBeenCalled();
    });
  });
});
