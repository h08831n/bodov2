import { CrmService } from '../crm.service';
import { TenantPrismaService, TenantTransactionService } from '../../../infra/tenancy';
import { SalesService } from '../../sales';
import { Prisma } from '@prisma/client';
import { BadRequestException } from '@nestjs/common';

describe('CrmService', () => {
  let service: CrmService;
  let mockPrisma: {
    crmLead: {
      create: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
    };
    companyProfile: {
      findUnique: jest.Mock;
    };
    currency: {
      findUnique: jest.Mock;
    };
    uom: {
      findFirst: jest.Mock;
    };
  };
  let mockTenantPrisma: TenantPrismaService;
  let mockTxService: TenantTransactionService;
  let mockSalesService: SalesService;

  const irtCurrency = {
    code: 'IRT',
    name: 'تومان ایران',
    symbol: 'تومان',
    decimals: 0,
    isActive: true,
  };

  const usdCurrency = {
    code: 'USD',
    name: 'دلار آمریکا',
    symbol: '$',
    decimals: 2,
    isActive: true,
  };

  beforeEach(() => {
    mockPrisma = {
      crmLead: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      companyProfile: {
        findUnique: jest.fn().mockResolvedValue({ defaultCurrencyCode: 'IRT' }),
      },
      currency: {
        findUnique: jest.fn().mockResolvedValue(irtCurrency),
      },
      uom: {
        findFirst: jest.fn().mockResolvedValue({ id: 'uom-kg', name: 'کیلوگرم', isActive: true }),
      },
    };

    mockTenantPrisma = {
      client: mockPrisma,
    } as unknown as TenantPrismaService;

    mockTxService = {
      run: jest.fn(async (cb) => cb()),
    } as unknown as TenantTransactionService;

    mockSalesService = {
      create: jest.fn(),
    } as unknown as SalesService;

    service = new CrmService(mockTenantPrisma, mockTxService, mockSalesService);
  });

  describe('create', () => {
    it('creates CRM opportunity with default NEW stage and currency-aware expectedRevenue', async () => {
      const mockCreated = {
        id: 'lead-1',
        title: 'تأمین میلگرد پروژه چیتگر',
        contactId: 'c-1',
        contactName: 'شرکت مهندسی عمران',
        contactPhone: '09121111111',
        stage: 'NEW',
        priority: 2,
        currencyCode: 'IRT',
        currency: irtCurrency,
        expectedRevenue: new Prisma.Decimal(120000000),
        expectedWeightKg: new Prisma.Decimal(4000),
        probability: 20,
        salespersonId: 'sp-1',
        salespersonName: 'کارشناس فروش',
        lostReasonId: null,
        lostNotes: null,
        saleOrderId: null,
        tags: '["پروژه ملی","فوری"]',
        notes: null,
        closeDate: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      mockPrisma.crmLead.create.mockResolvedValue(mockCreated);

      const result = await service.create(
        {
          title: 'تأمین میلگرد پروژه چیتگر',
          contactId: 'c-1',
          contactName: 'شرکت مهندسی عمران',
          contactPhone: '09121111111',
          priority: 2,
          currencyCode: 'IRT',
          expectedRevenue: '120000000',
          expectedWeightKg: '4000',
          tags: ['پروژه ملی', 'فوری'],
        },
        { id: 'sp-1', name: 'کارشناس فروش' },
      );

      expect(mockPrisma.crmLead.create).toHaveBeenCalled();
      expect(result.title).toBe('تأمین میلگرد پروژه چیتگر');
      expect(result.priority).toBe(2);
      expect(result.currencyCode).toBe('IRT');
      expect(result.expectedRevenue).toBe('120000000');
      expect(result.tags).toEqual(['پروژه ملی', 'فوری']);
    });
  });

  describe('transitionStage', () => {
    it('transitions stage and sets probability to 100 on WON', async () => {
      mockPrisma.crmLead.findFirst.mockResolvedValue({
        id: 'lead-1',
        stage: 'NEGOTIATION',
        probability: 70,
        currencyCode: 'IRT',
        currency: irtCurrency,
        expectedRevenue: new Prisma.Decimal(100),
        expectedWeightKg: new Prisma.Decimal(10),
        tags: '[]',
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      mockPrisma.crmLead.update.mockResolvedValue({
        id: 'lead-1',
        stage: 'WON',
        probability: 100,
        currencyCode: 'IRT',
        currency: irtCurrency,
        expectedRevenue: new Prisma.Decimal(100),
        expectedWeightKg: new Prisma.Decimal(10),
        tags: '[]',
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const res = await service.transitionStage('lead-1', { stage: 'WON' });
      expect(res.stage).toBe('WON');
      expect(res.probability).toBe(100);
    });

    it('requires lost reason or lost notes when marking as LOST', async () => {
      mockPrisma.crmLead.findFirst.mockResolvedValue({
        id: 'lead-1',
        stage: 'NEGOTIATION',
      });

      await expect(service.transitionStage('lead-1', { stage: 'LOST' })).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('convertToQuotation', () => {
    it('creates quotation via SalesService public facade and advances lead to QUOTED', async () => {
      mockPrisma.crmLead.findFirst.mockResolvedValue({
        id: 'lead-1',
        title: 'خرید تیرآهن ۱۸ اصفهان',
        contactId: 'c-1',
        contactName: 'فولاد غرب',
        currencyCode: 'IRT',
        currency: irtCurrency,
        expectedRevenue: new Prisma.Decimal(50000000),
        expectedWeightKg: new Prisma.Decimal(2000),
        probability: 20,
      });

      const mockQuotation = {
        id: 'ord-100',
        quotationNo: 'SQ-2026-00001',
        customerName: 'فولاد غرب',
        grandTotal: '55000000',
      };

      (mockSalesService.create as jest.Mock).mockResolvedValue(mockQuotation);

      mockPrisma.crmLead.update.mockResolvedValue({
        id: 'lead-1',
        title: 'خرید تیرآهن ۱۸ اصفهان',
        contactId: 'c-1',
        contactName: 'فولاد غرب',
        stage: 'QUOTED',
        probability: 60,
        saleOrderId: 'ord-100',
        currencyCode: 'IRT',
        currency: irtCurrency,
        expectedRevenue: new Prisma.Decimal(50000000),
        expectedWeightKg: new Prisma.Decimal(2000),
        tags: '[]',
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const result = await service.convertToQuotation('lead-1', {
        id: 'sp-1',
        name: 'کارشناس فروش',
      });

      expect(mockSalesService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          customerId: 'c-1',
          customerName: 'فولاد غرب',
          currencyCode: 'IRT',
        }),
        { id: 'sp-1', name: 'کارشناس فروش' },
      );
      expect(result.lead.stage).toBe('QUOTED');
      expect(result.lead.saleOrderId).toBe('ord-100');
    });
  });

  describe('getPipelineMetrics', () => {
    it('aggregates pipeline revenue strictly per currency without cross-currency summing', async () => {
      mockPrisma.crmLead.findMany.mockResolvedValue([
        {
          stage: 'NEW',
          currencyCode: 'IRT',
          currency: irtCurrency,
          expectedRevenue: new Prisma.Decimal(10000000),
          expectedWeightKg: new Prisma.Decimal(1000),
        },
        {
          stage: 'WON',
          currencyCode: 'IRT',
          currency: irtCurrency,
          expectedRevenue: new Prisma.Decimal(30000000),
          expectedWeightKg: new Prisma.Decimal(3000),
        },
        {
          stage: 'LOST',
          currencyCode: 'USD',
          currency: usdCurrency,
          expectedRevenue: new Prisma.Decimal('1500.50'),
          expectedWeightKg: new Prisma.Decimal(1000),
        },
      ]);

      const metrics = await service.getPipelineMetrics();
      expect(metrics.totalsByCurrency).toHaveLength(2);
      expect(metrics.totalsByCurrency.find((c) => c.currencyCode === 'IRT')?.totalRevenue).toBe(
        '40000000',
      );
      expect(metrics.totalsByCurrency.find((c) => c.currencyCode === 'USD')?.totalRevenue).toBe(
        '1500.50',
      );
      expect(metrics.totalWeightKg).toBe('5000');
      expect(metrics.totalLeads).toBe(3);
      expect(metrics.winRatePercent).toBe(50);
    });
  });
});
