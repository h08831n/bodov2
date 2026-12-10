import { PurchasesService } from '../purchases.service';
import { TenantPrismaService, TenantTransactionService } from '../../../infra/tenancy';
import { Prisma } from '@prisma/client';
import { BadRequestException } from '@nestjs/common';

describe('PurchasesService', () => {
  let service: PurchasesService;
  let mockPrisma: {
    purchaseOrder: {
      create: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
    };
    purchaseOrderLine: {
      createMany: jest.Mock;
      deleteMany: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
    };
    purchaseSaleAllocation: {
      create: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      update: jest.Mock;
    };
    saleOrderLine: {
      findUnique: jest.Mock;
      update: jest.Mock;
    };
    sourcingInquiry: {
      create: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
    };
    sourcingInquiryLine: {
      createMany: jest.Mock;
    };
    sequence: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    uom: {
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

  beforeEach(() => {
    mockPrisma = {
      purchaseOrder: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      purchaseOrderLine: {
        createMany: jest.fn(),
        deleteMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      purchaseSaleAllocation: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
      },
      saleOrderLine: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      sourcingInquiry: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
      },
      sourcingInquiryLine: {
        createMany: jest.fn(),
      },
      sequence: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      uom: {
        findMany: jest.fn().mockResolvedValue([{ id: 'uom-kg' }]),
      },
      companyProfile: {
        findUnique: jest.fn().mockResolvedValue({ defaultCurrencyCode: 'IRT' }),
      },
      currency: {
        findUnique: jest.fn().mockResolvedValue(irtCurrency),
      },
    };

    mockTenantPrisma = {
      client: mockPrisma,
    } as unknown as TenantPrismaService;

    mockTxService = {
      run: jest.fn(async (cb) => cb()),
    } as unknown as TenantTransactionService;

    service = new PurchasesService(mockTenantPrisma, mockTxService);
  });

  describe('create', () => {
    it('creates RFQ with PO sequence, calculates Decimal line totals & 10% VAT', async () => {
      mockPrisma.sequence.findUnique.mockResolvedValue({
        code: 'PURCHASE_ORDER',
        nextValue: 5n,
      });
      mockPrisma.sequence.update.mockResolvedValue({});

      const mockCreatedOrder = {
        id: 'po-1111-1111-1111',
        orderNo: 'PO-2026-00006',
        vendorId: 'vend-1111-1111',
        vendorName: 'فولاد مبارکه',
        stage: 'RFQ',
        date: new Date(),
        deliveryDate: null,
        buyerId: 'user-1',
        buyerName: 'کارشناس خرید',
        currencyCode: 'IRT',
        currency: irtCurrency,
        subtotal: new Prisma.Decimal(50000000),
        taxAmount: new Prisma.Decimal(5000000),
        grandTotal: new Prisma.Decimal(55000000),
        totalWeightKg: null,
        inquiryId: null,
        notes: 'تحویل درب کارخانه',
        version: 1,
        lines: [
          {
            id: 'line-1',
            orderId: 'po-1111-1111-1111',
            productId: null,
            productName: 'میلگرد ۱۴ ذوب آهن',
            mill: 'ذوب آهن اصفهان',
            uomId: 'uom-kg',
            uom: { id: 'uom-kg', name: 'کیلوگرم' },
            quantity: new Prisma.Decimal(2000),
            unitPrice: new Prisma.Decimal(25000),
            taxPercent: new Prisma.Decimal(10),
            totalPrice: new Prisma.Decimal(55000000),
            weightKg: null,
            allocatedQuantity: new Prisma.Decimal(0),
            receivedQuantity: new Prisma.Decimal(0),
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ],
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      mockPrisma.purchaseOrder.create.mockResolvedValue(mockCreatedOrder);

      const result = await service.create(
        {
          vendorId: 'vend-1111-1111',
          vendorName: 'فولاد مبارکه',
          currencyCode: 'IRT',
          notes: 'تحویل درب کارخانه',
          lines: [
            {
              productName: 'میلگرد ۱۴ ذوب آهن',
              mill: 'ذوب آهن اصفهان',
              uomId: 'uom-kg',
              quantity: '2000',
              unitPrice: '25000',
              taxPercent: 10,
            },
          ],
        },
        { id: 'user-1', name: 'کارشناس خرید' },
      );

      expect(mockPrisma.purchaseOrder.create).toHaveBeenCalled();
      expect(result.orderNo).toBe('PO-2026-00006');
      expect(result.currencyCode).toBe('IRT');
      expect(result.subtotal).toBe('50000000');
      expect(result.taxAmount).toBe('5000000');
      expect(result.grandTotal).toBe('55000000');
      expect(result.stage).toBe('RFQ');
    });
  });

  describe('update', () => {
    it('locks currency change after first line exists', async () => {
      mockPrisma.purchaseOrder.findFirst.mockResolvedValue({
        id: 'po-locked',
        stage: 'RFQ',
        currencyCode: 'IRT',
        subtotal: new Prisma.Decimal(100),
        taxAmount: new Prisma.Decimal(10),
        grandTotal: new Prisma.Decimal(110),
        totalWeightKg: null,
        lines: [{ id: 'line-1' }],
      });

      await expect(service.update('po-locked', { currencyCode: 'USD' })).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('transitionStage', () => {
    it('allows valid stage transition from RFQ to RFQ_SENT to PURCHASE_ORDER', async () => {
      mockPrisma.purchaseOrder.findFirst.mockResolvedValue({
        id: 'po-1',
        stage: 'RFQ',
        orderNo: 'PO-2026-00001',
        vendorId: 'v-1',
        vendorName: 'فولاد',
        date: new Date(),
        currencyCode: 'IRT',
        currency: irtCurrency,
        subtotal: new Prisma.Decimal(100),
        taxAmount: new Prisma.Decimal(10),
        grandTotal: new Prisma.Decimal(110),
        totalWeightKg: null,
        version: 1,
        lines: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      mockPrisma.purchaseOrder.update.mockResolvedValue({
        id: 'po-1',
        stage: 'RFQ_SENT',
        orderNo: 'PO-2026-00001',
        vendorId: 'v-1',
        vendorName: 'فولاد',
        date: new Date(),
        currencyCode: 'IRT',
        currency: irtCurrency,
        subtotal: new Prisma.Decimal(100),
        taxAmount: new Prisma.Decimal(10),
        grandTotal: new Prisma.Decimal(110),
        totalWeightKg: null,
        version: 2,
        lines: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const res = await service.transitionStage('po-1', { stage: 'RFQ_SENT' });
      expect(res.stage).toBe('RFQ_SENT');
    });

    it('rejects invalid stage transition (e.g. RFQ to DONE directly)', async () => {
      mockPrisma.purchaseOrder.findFirst.mockResolvedValue({
        id: 'po-1',
        stage: 'RFQ',
      });

      await expect(service.transitionStage('po-1', { stage: 'DONE' })).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('allocation', () => {
    it('allocates purchase line to sale line successfully', async () => {
      mockPrisma.saleOrderLine.findUnique.mockResolvedValue({
        id: 'so-line-1',
        productName: 'تیرآهن ۱۶',
        quantity: new Prisma.Decimal(5000),
        allocatedQuantity: new Prisma.Decimal(1000),
        order: { id: 'so-1', customerName: 'پارس' },
      });

      mockPrisma.purchaseOrderLine.findUnique.mockResolvedValue({
        id: 'po-line-1',
        productName: 'تیرآهن ۱۶',
        quantity: new Prisma.Decimal(10000),
        allocatedQuantity: new Prisma.Decimal(2000),
        order: { id: 'po-1', orderNo: 'PO-100', vendorName: 'ذوب آهن' },
      });

      mockPrisma.purchaseSaleAllocation.create.mockResolvedValue({
        id: 'alloc-1',
        saleOrderLineId: 'so-line-1',
        purchaseOrderLineId: 'po-line-1',
        allocatedQuantity: new Prisma.Decimal(3000),
        status: 'COMMITTED',
        version: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
        saleOrderLine: {
          id: 'so-line-1',
          productName: 'تیرآهن ۱۶',
          quantity: new Prisma.Decimal(5000),
          allocatedQuantity: new Prisma.Decimal(4000),
          order: { id: 'so-1', quotationNo: 'SQ-1', customerName: 'پارس' },
        },
        purchaseOrderLine: {
          id: 'po-line-1',
          productName: 'تیرآهن ۱۶',
          quantity: new Prisma.Decimal(10000),
          allocatedQuantity: new Prisma.Decimal(5000),
          order: { id: 'po-1', orderNo: 'PO-100', vendorName: 'ذوب آهن' },
        },
      });

      mockPrisma.saleOrderLine.update.mockResolvedValue({});
      mockPrisma.purchaseOrderLine.update.mockResolvedValue({});

      const result = await service.allocate({
        saleOrderLineId: 'so-line-1',
        purchaseOrderLineId: 'po-line-1',
        allocatedQuantity: '3000',
      });

      expect(result.id).toBe('alloc-1');
      expect(result.allocatedQuantity).toBe('3000');
      expect(mockPrisma.saleOrderLine.update).toHaveBeenCalledWith({
        where: { id: 'so-line-1' },
        data: { allocatedQuantity: { increment: expect.any(Object) } },
      });
      expect(mockPrisma.purchaseOrderLine.update).toHaveBeenCalledWith({
        where: { id: 'po-line-1' },
        data: { allocatedQuantity: { increment: expect.any(Object) } },
      });
    });

    it('rejects allocation when requested quantity exceeds sale line remaining', async () => {
      mockPrisma.saleOrderLine.findUnique.mockResolvedValue({
        id: 'so-line-1',
        quantity: new Prisma.Decimal(2000),
        allocatedQuantity: new Prisma.Decimal(1500),
      });

      mockPrisma.purchaseOrderLine.findUnique.mockResolvedValue({
        id: 'po-line-1',
        quantity: new Prisma.Decimal(10000),
        allocatedQuantity: new Prisma.Decimal(0),
      });

      await expect(
        service.allocate({
          saleOrderLineId: 'so-line-1',
          purchaseOrderLineId: 'po-line-1',
          allocatedQuantity: '1000',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects allocation when requested quantity exceeds purchase line remaining', async () => {
      mockPrisma.saleOrderLine.findUnique.mockResolvedValue({
        id: 'so-line-1',
        quantity: new Prisma.Decimal(5000),
        allocatedQuantity: new Prisma.Decimal(0),
      });

      mockPrisma.purchaseOrderLine.findUnique.mockResolvedValue({
        id: 'po-line-1',
        quantity: new Prisma.Decimal(2000),
        allocatedQuantity: new Prisma.Decimal(1800),
      });

      await expect(
        service.allocate({
          saleOrderLineId: 'so-line-1',
          purchaseOrderLineId: 'po-line-1',
          allocatedQuantity: '500',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('releases allocation and decrements allocated quantities on both lines', async () => {
      mockPrisma.purchaseSaleAllocation.findUnique.mockResolvedValue({
        id: 'alloc-1',
        saleOrderLineId: 'so-line-1',
        purchaseOrderLineId: 'po-line-1',
        allocatedQuantity: new Prisma.Decimal(1500),
        status: 'COMMITTED',
        notes: null,
      });

      mockPrisma.purchaseSaleAllocation.update.mockResolvedValue({
        id: 'alloc-1',
        saleOrderLineId: 'so-line-1',
        purchaseOrderLineId: 'po-line-1',
        allocatedQuantity: new Prisma.Decimal(1500),
        status: 'RELEASED',
        version: 2,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      mockPrisma.saleOrderLine.update.mockResolvedValue({});
      mockPrisma.purchaseOrderLine.update.mockResolvedValue({});

      const result = await service.releaseAllocation('alloc-1', 'انصراف خریدار');
      expect(result.status).toBe('RELEASED');
      expect(mockPrisma.saleOrderLine.update).toHaveBeenCalledWith({
        where: { id: 'so-line-1' },
        data: { allocatedQuantity: { decrement: expect.any(Object) } },
      });
      expect(mockPrisma.purchaseOrderLine.update).toHaveBeenCalledWith({
        where: { id: 'po-line-1' },
        data: { allocatedQuantity: { decrement: expect.any(Object) } },
      });
    });
  });

  describe('sourcingInquiry', () => {
    it('creates sourcing inquiry with INQ sequence number and line items', async () => {
      mockPrisma.sequence.findUnique.mockResolvedValue({
        code: 'SOURCING_INQUIRY',
        nextValue: 2n,
      });
      mockPrisma.sequence.update.mockResolvedValue({});

      mockPrisma.sourcingInquiry.create.mockResolvedValue({
        id: 'inq-1',
        inquiryNo: 'INQ-2026-00003',
        title: 'استعلام تیرآهن پروژه چیتگر',
        stage: 'OPEN',
        saleOrderId: null,
        currencyCode: 'IRT',
        currency: irtCurrency,
        notes: null,
        lines: [
          {
            id: 'line-1',
            inquiryId: 'inq-1',
            productId: null,
            productName: 'تیرآهن ۱۸ اصفهان',
            mill: 'ذوب آهن',
            uomId: 'uom-kg',
            uom: { id: 'uom-kg', name: 'کیلوگرم' },
            quantity: new Prisma.Decimal(50000),
            targetPrice: new Prisma.Decimal(27000),
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ],
        orders: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      });

      const result = await service.createInquiry({
        title: 'استعلام تیرآهن پروژه چیتگر',
        currencyCode: 'IRT',
        lines: [
          {
            productName: 'تیرآهن ۱۸ اصفهان',
            mill: 'ذوب آهن',
            uomId: 'uom-kg',
            quantity: '50000',
            targetPrice: '27000',
          },
        ],
      });

      expect(result.inquiryNo).toBe('INQ-2026-00003');
      expect(result.title).toBe('استعلام تیرآهن پروژه چیتگر');
      expect(result.lines?.[0]!.quantity).toBe('50000');
      expect(result.lines?.[0]!.targetPrice).toBe('27000');
    });
  });
});
