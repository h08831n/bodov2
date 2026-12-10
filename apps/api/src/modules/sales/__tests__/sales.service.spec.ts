import { BadRequestException, NotFoundException } from '@nestjs/common';
import { SalesService } from '../sales.service';
import { TenantPrismaService, TenantTransactionService } from '../../../infra/tenancy';
import { Prisma } from '@prisma/client';

describe('SalesService', () => {
  let service: SalesService;
  let mockPrisma: {
    saleOrder: {
      create: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
    };
    saleOrderLine: {
      createMany: jest.Mock;
      deleteMany: jest.Mock;
    };
    sequence: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    uom: {
      findMany: jest.Mock;
    };
    product: {
      findMany: jest.Mock;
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
      saleOrder: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      saleOrderLine: {
        createMany: jest.fn(),
        deleteMany: jest.fn(),
      },
      sequence: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      uom: {
        findMany: jest.fn().mockResolvedValue([{ id: 'uom-kg' }]),
      },
      product: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'prod-1',
            name: 'میلگرد ۱۴ ذوب آهن',
            defaultSalesUomId: 'uom-kg',
            salesUoms: [{ uomId: 'uom-kg' }, { uomId: 'uom-branch' }],
          },
        ]),
      },
      companyProfile: {
        findUnique: jest.fn().mockResolvedValue({ defaultCurrencyCode: 'IRT' }),
      },
      currency: {
        findUnique: jest.fn().mockImplementation(async ({ where }: { where: { code: string } }) => {
          if (where.code === 'USD') return usdCurrency;
          return irtCurrency;
        }),
      },
    };

    mockTenantPrisma = {
      client: mockPrisma,
    } as unknown as TenantPrismaService;

    mockTxService = {
      run: jest.fn(async (cb) => cb()),
    } as unknown as TenantTransactionService;

    service = new SalesService(mockTenantPrisma, mockTxService);
  });

  describe('create', () => {
    it('creates quotation with SQ sequence, calculates Decimal totals & 10% tax', async () => {
      const now = new Date();
      mockPrisma.sequence.findUnique.mockResolvedValue({
        code: 'SALE_QUOTATION',
        nextValue: 10n,
      });
      mockPrisma.sequence.update.mockResolvedValue({});

      const mockCreatedOrder = {
        id: 'ord-1111-1111-1111',
        quotationNo: 'SQ-2026-00011',
        orderNo: null,
        customerId: 'cust-1111-1111',
        customerName: 'فولاد غرب',
        stage: 'DRAFT',
        date: now,
        expiryDate: null,
        salespersonId: 'sp-1',
        salespersonName: 'کارشناس فروش',
        currencyCode: 'IRT',
        currency: { code: 'IRT', symbol: 'تومان', decimals: 0 },
        subtotal: new Prisma.Decimal(285000000),
        taxAmount: new Prisma.Decimal(28500000),
        freightAmount: new Prisma.Decimal(0),
        grandTotal: new Prisma.Decimal(313500000),
        totalWeightKg: null,
        shippingAddress: null,
        portalTokenHash: null,
        portalTokenRevokedAt: null,
        weighbridgeSlips: [],
        lostReasonId: null,
        lostNotes: null,
        notes: 'تحویل انبار تهران',
        lines: [
          {
            id: 'line-1',
            orderId: 'ord-1111-1111-1111',
            productId: 'prod-1',
            productName: 'میلگرد ۱۴ ذوب آهن',
            mill: 'ذوب آهن اصفهان',
            uomId: 'uom-kg',
            uom: { id: 'uom-kg', name: 'کیلوگرم' },
            quantity: new Prisma.Decimal(10000),
            unitPrice: new Prisma.Decimal(28500),
            taxPercent: new Prisma.Decimal(10),
            totalPrice: new Prisma.Decimal(313500000),
            weightKg: null,
            allocatedQuantity: new Prisma.Decimal(0),
            createdAt: now,
            updatedAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };

      mockPrisma.saleOrder.create.mockResolvedValue(mockCreatedOrder);

      const result = await service.create(
        {
          customerId: 'cust-1111-1111',
          customerName: 'فولاد غرب',
          currencyCode: 'IRT',
          notes: 'تحویل انبار تهران',
          lines: [
            {
              productId: 'prod-1',
              productName: 'میلگرد ۱۴ ذوب آهن',
              mill: 'ذوب آهن اصفهان',
              uomId: 'uom-kg',
              quantity: '10000',
              unitPrice: '28500',
              taxPercent: 10,
            },
          ],
        },
        { id: 'sp-1', name: 'کارشناس فروش' },
      );

      expect(mockTxService.run).toHaveBeenCalledTimes(1);
      expect(result.quotationNo).toBe('SQ-2026-00011');
      expect(result.currencyCode).toBe('IRT');
      expect(result.subtotal).toBe('285000000');
      expect(result.taxAmount).toBe('28500000');
      expect(result.grandTotal).toBe('313500000');
      expect(result.totalWeightKg).toBeNull();
      expect(result.lines).toHaveLength(1);
      expect(result.lines![0]!.totalPrice).toBe('313500000');
    });

    it('rejects fractional decimal precision not allowed by IRT (decimals=0)', async () => {
      mockPrisma.sequence.findUnique.mockResolvedValue({ code: 'SALE_QUOTATION', nextValue: 1n });
      await expect(
        service.create({
          customerId: 'cust-1',
          customerName: 'فولاد غرب',
          currencyCode: 'IRT',
          lines: [
            {
              productName: 'میلگرد',
              mill: 'ذوب آهن',
              uomId: 'uom-kg',
              quantity: '1',
              unitPrice: '100.50',
              taxPercent: 0,
            },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('computes exact USD totals with 0.1 + 0.2 precision using Prisma.Decimal', async () => {
      const now = new Date();
      mockPrisma.sequence.findUnique.mockResolvedValue({ code: 'SALE_QUOTATION', nextValue: 2n });
      mockPrisma.sequence.update.mockResolvedValue({});
      mockPrisma.saleOrder.create.mockImplementation(async ({ data }) => ({
        ...data,
        quotationNo: 'SQ-2026-00003',
        orderNo: null,
        date: now,
        currency: usdCurrency,
        weighbridgeSlips: [],
        lines: [],
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      }));

      const result = await service.create({
        customerId: 'cust-1',
        customerName: 'Global Buyer',
        currencyCode: 'USD',
        freightAmount: '0',
        lines: [
          {
            productName: 'Billet A',
            mill: 'Mill A',
            uomId: 'uom-kg',
            quantity: '1',
            unitPrice: '0.10',
            taxPercent: 0,
          },
          {
            productName: 'Billet B',
            mill: 'Mill A',
            uomId: 'uom-kg',
            quantity: '1',
            unitPrice: '0.20',
            taxPercent: 0,
          },
        ],
      });

      expect(result.currencyCode).toBe('USD');
      expect(result.subtotal).toBe('0.30');
      expect(result.grandTotal).toBe('0.30');
    });

    it('rejects product line UoM outside allowed sales UoMs', async () => {
      mockPrisma.uom.findMany.mockResolvedValue([{ id: 'uom-meter' }]);
      await expect(
        service.create({
          customerId: 'cust-1',
          customerName: 'فولاد غرب',
          lines: [
            {
              productId: 'prod-1',
              productName: 'میلگرد ۱۴',
              mill: 'ذوب آهن',
              uomId: 'uom-meter',
              quantity: '10',
              unitPrice: '1000',
              taxPercent: 10,
            },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('update', () => {
    it('locks currencyCode change once at least one line already exists', async () => {
      mockPrisma.saleOrder.findFirst.mockResolvedValue({
        id: 'ord-locked',
        stage: 'DRAFT',
        currencyCode: 'IRT',
        currency: irtCurrency,
        subtotal: new Prisma.Decimal(1000),
        taxAmount: new Prisma.Decimal(100),
        freightAmount: new Prisma.Decimal(0),
        grandTotal: new Prisma.Decimal(1100),
        totalWeightKg: null,
        lines: [{ id: 'line-1' }],
      });

      await expect(service.update('ord-locked', { currencyCode: 'USD' })).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('transitionStage', () => {
    it('assigns SO sequence number when transitioning to CONFIRMED', async () => {
      const now = new Date();
      const existingOrder = {
        id: 'ord-1',
        quotationNo: 'SQ-2026-00001',
        orderNo: null,
        customerId: 'cust-1',
        customerName: 'فولاد غرب',
        stage: 'SENT',
        date: now,
        expiryDate: null,
        salespersonId: null,
        salespersonName: null,
        currencyCode: 'IRT',
        currency: irtCurrency,
        subtotal: new Prisma.Decimal(100000),
        taxAmount: new Prisma.Decimal(10000),
        freightAmount: new Prisma.Decimal(0),
        grandTotal: new Prisma.Decimal(110000),
        totalWeightKg: null,
        shippingAddress: null,
        portalTokenHash: null,
        portalTokenRevokedAt: null,
        weighbridgeSlips: [],
        lostReasonId: null,
        lostNotes: null,
        notes: null,
        lines: [],
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };

      mockPrisma.saleOrder.findFirst.mockResolvedValue(existingOrder);
      mockPrisma.sequence.findUnique.mockResolvedValue({
        code: 'SALE_ORDER',
        nextValue: 5n,
      });
      mockPrisma.sequence.update.mockResolvedValue({});

      mockPrisma.saleOrder.update.mockResolvedValue({
        ...existingOrder,
        stage: 'CONFIRMED',
        orderNo: 'SO-2026-00006',
      });

      const result = await service.transitionStage('ord-1', {
        stage: 'CONFIRMED',
      });

      expect(result.stage).toBe('CONFIRMED');
      expect(result.orderNo).toBe('SO-2026-00006');
    });

    it('stores lostReasonId and lostNotes when transitioning to LOST', async () => {
      const now = new Date();
      const existingOrder = {
        id: 'ord-1',
        quotationNo: 'SQ-2026-00001',
        orderNo: null,
        customerId: 'cust-1',
        customerName: 'فولاد غرب',
        stage: 'SENT',
        date: now,
        expiryDate: null,
        salespersonId: null,
        salespersonName: null,
        currencyCode: 'IRT',
        currency: irtCurrency,
        subtotal: new Prisma.Decimal(100000),
        taxAmount: new Prisma.Decimal(10000),
        freightAmount: new Prisma.Decimal(0),
        grandTotal: new Prisma.Decimal(110000),
        totalWeightKg: null,
        shippingAddress: null,
        portalTokenHash: null,
        portalTokenRevokedAt: null,
        weighbridgeSlips: [],
        lostReasonId: null,
        lostNotes: null,
        notes: null,
        lines: [],
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };

      mockPrisma.saleOrder.findFirst.mockResolvedValue(existingOrder);
      mockPrisma.saleOrder.update.mockResolvedValue({
        ...existingOrder,
        stage: 'LOST',
        lostReasonId: 'reason-price-high',
        lostNotes: 'قیمت بازار ۲٪ ارزان‌تر بود',
      });

      const result = await service.transitionStage('ord-1', {
        stage: 'LOST',
        lostReasonId: 'reason-price-high',
        lostNotes: 'قیمت بازار ۲٪ ارزان‌تر بود',
      });

      expect(result.stage).toBe('LOST');
      expect(result.lostReasonId).toBe('reason-price-high');
      expect(result.lostNotes).toBe('قیمت بازار ۲٪ ارزان‌تر بود');
    });

    it('confirmQuotation automatically transitions order to CONFIRMED stage', async () => {
      const now = new Date();
      const existingOrder = {
        id: 'ord-confirm-1',
        quotationNo: 'SQ-1403-00001',
        orderNo: null,
        customerId: 'cust-1',
        customerName: 'فولاد غرب',
        stage: 'DRAFT',
        date: now,
        expiryDate: null,
        salespersonId: null,
        salespersonName: null,
        currencyCode: 'IRT',
        currency: irtCurrency,
        subtotal: new Prisma.Decimal(100000),
        taxAmount: new Prisma.Decimal(10000),
        freightAmount: new Prisma.Decimal(5000),
        grandTotal: new Prisma.Decimal(115000),
        totalWeightKg: new Prisma.Decimal(2000),
        shippingAddress: 'انبار شورآباد',
        portalTokenHash: 'hash',
        portalTokenRevokedAt: null,
        weighbridgeSlips: [],
        lostReasonId: null,
        lostNotes: null,
        notes: null,
        lines: [],
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };

      mockPrisma.saleOrder.findFirst.mockResolvedValue(existingOrder);
      mockPrisma.sequence.findUnique.mockResolvedValue({
        code: 'SALE_ORDER',
        nextValue: 12n,
      });
      mockPrisma.sequence.update.mockResolvedValue({});

      mockPrisma.saleOrder.update.mockResolvedValue({
        ...existingOrder,
        stage: 'CONFIRMED',
        orderNo: 'SO-1403-0013',
      });

      const result = await service.confirmQuotation('ord-confirm-1');

      expect(result.stage).toBe('CONFIRMED');
      expect(result.orderNo).toBe('SO-1403-0013');
      expect(result.freightAmount).toBe('5000');
      expect(result.shippingAddress).toBe('انبار شورآباد');
    });
  });

  describe('portal links & currency report', () => {
    it('creates and revokes a >=32B portal token storing only SHA-256 hash', async () => {
      mockPrisma.saleOrder.findFirst.mockResolvedValue({ id: 'ord-1' });
      mockPrisma.saleOrder.update.mockResolvedValue({});

      const created = await service.createPortalLink('ord-1', 24);
      expect(created.token.length).toBeGreaterThanOrEqual(43);
      expect(mockPrisma.saleOrder.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'ord-1' },
          data: expect.objectContaining({
            portalTokenHash: expect.stringMatching(/^[0-9a-f]{64}$/),
            portalTokenRevokedAt: null,
          }),
        }),
      );

      await service.revokePortalLink('ord-1');
      expect(mockPrisma.saleOrder.update).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: { id: 'ord-1' },
          data: expect.objectContaining({
            portalTokenRevokedAt: expect.any(Date),
          }),
        }),
      );
    });

    it('groups sales report strictly by currency without summing across currencies', async () => {
      mockPrisma.saleOrder.findMany.mockResolvedValue([
        {
          currencyCode: 'IRT',
          currency: irtCurrency,
          subtotal: new Prisma.Decimal(100000),
          taxAmount: new Prisma.Decimal(10000),
          freightAmount: new Prisma.Decimal(0),
          grandTotal: new Prisma.Decimal(110000),
        },
        {
          currencyCode: 'USD',
          currency: usdCurrency,
          subtotal: new Prisma.Decimal('10.25'),
          taxAmount: new Prisma.Decimal('1.03'),
          freightAmount: new Prisma.Decimal('0'),
          grandTotal: new Prisma.Decimal('11.28'),
        },
      ]);

      const report = await service.getCurrencyReport();
      expect(report).toHaveLength(2);
      const irt = report.find((r) => r.currencyCode === 'IRT')!;
      const usd = report.find((r) => r.currencyCode === 'USD')!;
      expect(irt.grandTotal).toBe('110000');
      expect(usd.grandTotal).toBe('11.28');
    });

    it('throws NotFoundException when creating portal link for missing order', async () => {
      mockPrisma.saleOrder.findFirst.mockResolvedValue(null);
      await expect(service.createPortalLink('missing')).rejects.toThrow(NotFoundException);
    });
  });
});
