import { ProductsService } from '../products.service';
import { TenantPrismaService, TenantTransactionService } from '../../../infra/tenancy';
import { Prisma } from '@prisma/client';
import { NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';

describe('ProductsService (Odoo 17 Product Models & Flexible UoM)', () => {
  let service: ProductsService;
  let mockPrisma: {
    product: {
      create: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
    };
    productSalesUom: {
      deleteMany: jest.Mock;
    };
    productTemplate: {
      create: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
    };
    productCategory: {
      create: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
    };
    productAttribute: {
      create: jest.Mock;
      findMany: jest.Mock;
    };
    supplierInfo: {
      create: jest.Mock;
      delete: jest.Mock;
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

  const uomKg = {
    id: 'uom-kg',
    categoryId: 'cat-weight',
    name: 'کیلوگرم',
    isActive: true,
    category: { id: 'cat-weight', name: 'وزن' },
  };
  const uomBranch = {
    id: 'uom-branch',
    categoryId: 'cat-count',
    name: 'شاخه',
    isActive: true,
    category: { id: 'cat-count', name: 'تعداد' },
  };

  beforeEach(() => {
    mockPrisma = {
      product: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      productSalesUom: {
        deleteMany: jest.fn(),
      },
      productTemplate: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      productCategory: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
      },
      productAttribute: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      supplierInfo: {
        create: jest.fn(),
        delete: jest.fn(),
      },
      uom: {
        findMany: jest.fn().mockResolvedValue([uomKg, uomBranch]),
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

    service = new ProductsService(mockTenantPrisma, mockTxService);
  });

  describe('createTemplate (Odoo 17 product.template)', () => {
    it('creates a product template with currency, decimal sales price, cost price, and invoicing policy', async () => {
      const now = new Date();
      const mockTemplate = {
        id: 't-1',
        name: 'میلگرد آجدار ذوب آهن اصفهان',
        type: 'STORABLE',
        invoicingPolicy: 'ORDERED',
        categoryId: null,
        defaultCode: 'REBAR-ISF',
        barcode: '62600001',
        currencyCode: 'IRT',
        currency: { code: 'IRT', decimals: 0 },
        salesPrice: new Prisma.Decimal(28500),
        costPrice: new Prisma.Decimal(27000),
        uomId: null,
        purchaseUomId: null,
        canBeSold: true,
        canBePurchased: true,
        descriptionSale: 'تحویل درب کارخانه',
        descriptionPurchase: null,
        internalNotes: null,
        weightKg: new Prisma.Decimal(1.58),
        isActive: true,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        category: null,
        uom: null,
        purchaseUom: null,
        variants: [],
      };

      mockPrisma.productTemplate.create.mockResolvedValue(mockTemplate);

      const result = await service.createTemplate({
        name: 'میلگرد آجدار ذوب آهن اصفهان',
        type: 'STORABLE',
        currencyCode: 'IRT',
        salesPrice: '28500',
        costPrice: '27000',
        canBeSold: true,
        canBePurchased: true,
      });

      expect(mockPrisma.productTemplate.create).toHaveBeenCalledTimes(1);
      expect(result.name).toBe('میلگرد آجدار ذوب آهن اصفهان');
      expect(result.currencyCode).toBe('IRT');
      expect(result.salesPrice).toBe('28500');
      expect(result.costPrice).toBe('27000');
      expect(result.type).toBe('STORABLE');
    });
  });

  describe('create (Product Variant)', () => {
    it('creates a steel product with multiple allowed sales UoMs across categories without forced conversion', async () => {
      const now = new Date();
      mockPrisma.product.findUnique.mockResolvedValue(null);

      const mockProduct = {
        id: 'p1111111-1111-1111-1111-111111111111',
        templateId: null,
        code: 'REBAR-16-A3-ISF',
        name: 'میلگرد ۱۶ آجدار A3 ذوب آهن',
        category: 'REBAR',
        mill: 'ذوب آهن اصفهان',
        standard: 'A3',
        size: '16',
        defaultSalesUomId: 'uom-kg',
        defaultSalesUom: uomKg,
        salesUoms: [{ uom: uomKg }, { uom: uomBranch }],
        currencyCode: 'IRT',
        currency: { code: 'IRT', decimals: 0 },
        salesPrice: new Prisma.Decimal(28500),
        priceExtra: new Prisma.Decimal(0),
        barcode: null,
        isActive: true,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };

      mockPrisma.product.create.mockResolvedValue(mockProduct);

      const result = await service.create({
        code: 'REBAR-16-A3-ISF',
        name: 'میلگرد ۱۶ آجدار A3 ذوب آهن',
        category: 'REBAR',
        mill: 'ذوب آهن اصفهان',
        standard: 'A3',
        size: '16',
        defaultSalesUomId: 'uom-kg',
        allowedSalesUomIds: ['uom-kg', 'uom-branch'],
        currencyCode: 'IRT',
        salesPrice: '28500',
      });

      expect(result.code).toBe('REBAR-16-A3-ISF');
      expect(result.salesPrice).toBe('28500');
      expect(result.currencyCode).toBe('IRT');
      expect(result.defaultSalesUomId).toBe('uom-kg');
      expect(result.allowedSalesUomIds).toEqual(['uom-kg', 'uom-branch']);
    });

    it('throws ConflictException on duplicate product code', async () => {
      mockPrisma.product.findUnique.mockResolvedValue({
        id: 'existing-id',
        code: 'REBAR-16',
        deletedAt: null,
      });

      await expect(
        service.create({
          code: 'REBAR-16',
          name: 'تکراری',
          category: 'REBAR',
          mill: 'ذوب آهن',
          standard: 'A3',
          size: '16',
          defaultSalesUomId: 'uom-kg',
          allowedSalesUomIds: ['uom-kg'],
          currencyCode: 'IRT',
          salesPrice: '1000',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects unknown or inactive UoM IDs', async () => {
      mockPrisma.product.findUnique.mockResolvedValue(null);
      mockPrisma.uom.findMany.mockResolvedValue([uomKg]);

      await expect(
        service.create({
          code: 'REBAR-18',
          name: 'تست واحد نامعتبر',
          category: 'REBAR',
          mill: 'ذوب آهن',
          standard: 'A3',
          size: '18',
          defaultSalesUomId: 'uom-kg',
          allowedSalesUomIds: ['uom-kg', 'uom-missing'],
          currencyCode: 'IRT',
          salesPrice: '1000',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('findById', () => {
    it('throws NotFoundException when product does not exist', async () => {
      mockPrisma.product.findFirst.mockResolvedValue(null);

      await expect(service.findById('non-existent')).rejects.toThrow(NotFoundException);
    });
  });
});
