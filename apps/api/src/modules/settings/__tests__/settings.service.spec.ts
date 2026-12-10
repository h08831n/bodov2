import { SettingsService } from '../settings.service';
import { TenantPrismaService } from '../../../infra/tenancy';
import { Prisma } from '@prisma/client';
import { NotFoundException } from '@nestjs/common';
import { moneyToPersianWords } from '../../../common/money';
import { generateShareToken, hashShareToken } from '../../../common/security/share-token.util';

describe('SettingsService', () => {
  let service: SettingsService;
  let mockPrisma: {
    companyProfile: {
      findUnique: jest.Mock;
      create: jest.Mock;
      upsert: jest.Mock;
    };
    currency: {
      findUnique: jest.Mock;
    };
    saleOrder: {
      findFirst: jest.Mock;
    };
    invoiceShareLink: {
      create: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
    };
  };
  let mockTenantPrisma: TenantPrismaService;

  beforeEach(() => {
    mockPrisma = {
      companyProfile: {
        findUnique: jest.fn(),
        create: jest.fn(),
        upsert: jest.fn(),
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
      saleOrder: {
        findFirst: jest.fn(),
      },
      invoiceShareLink: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
    };

    mockTenantPrisma = {
      client: mockPrisma,
    } as unknown as TenantPrismaService;

    service = new SettingsService(mockTenantPrisma);
  });

  describe('moneyToPersianWords', () => {
    it('converts amounts to Persian words with explicit currency name (never hardcoded)', () => {
      expect(moneyToPersianWords('0', 'تومان ایران')).toBe('صفر تومان ایران');
      expect(moneyToPersianWords('25000', 'ریال ایران')).toBe('بیست و پنج هزار ریال ایران');
      expect(moneyToPersianWords('305800000', 'تومان')).toBe(
        'سیصد و پنج میلیون و هشتصد هزار تومان',
      );
      expect(moneyToPersianWords('1250000000', 'تومان')).toBe(
        'یک میلیارد و دویست و پنجاه میلیون تومان',
      );
    });
  });

  describe('getSettings', () => {
    it('returns existing company profile with logoFileId and IRT default', async () => {
      const now = new Date();
      mockPrisma.companyProfile.findUnique.mockResolvedValue({
        id: 1,
        name: 'آهن پیشتاز',
        legalName: 'شرکت آهن پیشتاز سهامی خاص',
        nationalId: '10103829100',
        registrationNo: '584920',
        economicCode: '411567891234',
        phone: '02154019000',
        email: 'info@iron.ir',
        website: 'https://iron.ir',
        address: 'شادآباد',
        postalCode: '1378945612',
        bankName: 'بانک ملت',
        accountNumber: '5849-2011',
        iban: 'IR820120000000005849201133',
        defaultCurrencyCode: 'IRT',
        defaultTaxRate: new Prisma.Decimal(10),
        defaultQuoteValidityDays: 1,
        termsAndConditions: 'شرایط باسکول',
        logoFileId: null,
        updatedAt: now,
      });

      const result = await service.getSettings();

      expect(result.id).toBe(1);
      expect(result.name).toBe('آهن پیشتاز');
      expect(result.defaultCurrencyCode).toBe('IRT');
      expect(result.defaultTaxRate).toBe(10);
      expect(result.iban).toBe('IR820120000000005849201133');
    });

    it('creates default profile if none exists', async () => {
      const now = new Date();
      mockPrisma.companyProfile.findUnique.mockResolvedValue(null);
      mockPrisma.companyProfile.create.mockResolvedValue({
        id: 1,
        name: '',
        legalName: null,
        nationalId: null,
        registrationNo: null,
        economicCode: null,
        phone: null,
        email: null,
        website: null,
        address: null,
        postalCode: null,
        bankName: null,
        accountNumber: null,
        iban: null,
        defaultCurrencyCode: 'IRT',
        defaultTaxRate: new Prisma.Decimal(10),
        defaultQuoteValidityDays: 1,
        termsAndConditions: null,
        logoFileId: null,
        updatedAt: now,
      });

      const result = await service.getSettings();

      expect(mockPrisma.companyProfile.create).toHaveBeenCalled();
      expect(result.id).toBe(1);
      expect(result.defaultCurrencyCode).toBe('IRT');
    });
  });

  describe('updateSettings', () => {
    it('upserts company profile with new parameters', async () => {
      const now = new Date();
      mockPrisma.companyProfile.upsert.mockResolvedValue({
        id: 1,
        name: 'فولاد نوین',
        legalName: 'بازرگانی فولاد نوین پارس',
        nationalId: '10109999999',
        registrationNo: '123456',
        economicCode: '411122233344',
        phone: '02188888888',
        email: 'info@novin.com',
        website: null,
        address: 'شادآباد',
        postalCode: '1111111111',
        bankName: 'بانک تجارت',
        accountNumber: '123-456',
        iban: 'IR123456789012345678901234',
        defaultCurrencyCode: 'IRT',
        defaultTaxRate: new Prisma.Decimal(10),
        defaultQuoteValidityDays: 2,
        termsAndConditions: 'تسویه نقدی',
        logoFileId: 'logo-file-uuid',
        updatedAt: now,
      });

      const result = await service.updateSettings({
        name: 'فولاد نوین',
        bankName: 'بانک تجارت',
        defaultQuoteValidityDays: 2,
      });

      expect(result.name).toBe('فولاد نوین');
      expect(result.bankName).toBe('بانک تجارت');
      expect(result.defaultQuoteValidityDays).toBe(2);
      expect(result.logoFileId).toBe('logo-file-uuid');
    });
  });

  describe('getOfficialInvoiceData', () => {
    it('generates standard official invoice with currency-aware Decimal strings and Persian words', async () => {
      const now = new Date();
      mockPrisma.companyProfile.findUnique.mockResolvedValue({
        id: 1,
        name: 'شرکت بازرگانی آهن پیشتاز',
        legalName: 'شرکت بازرگانی آهن پیشتاز (سهامی خاص)',
        nationalId: '10103829100',
        registrationNo: '584920',
        economicCode: '411567891234',
        phone: '02154019000',
        email: 'info@iron.ir',
        website: null,
        address: 'تهران، بازار آهن شادآباد',
        postalCode: '1378945612',
        bankName: 'بانک ملت',
        accountNumber: '5849-2011',
        iban: 'IR820120000000005849201133',
        defaultCurrencyCode: 'IRT',
        defaultTaxRate: new Prisma.Decimal(10),
        defaultQuoteValidityDays: 1,
        termsAndConditions: 'تسویه بر مبنای باسکول رسمی',
        logoFileId: null,
        updatedAt: now,
      });

      const mockOrder = {
        id: '11111111-1111-4111-8111-111111111111',
        quotationNo: 'SQ-1403-0001',
        orderNo: 'SO-1403-0001',
        customerName: 'صنایع ساختمانی سهند',
        date: now,
        expiryDate: now,
        currencyCode: 'IRT',
        currency: { code: 'IRT', name: 'تومان ایران', symbol: 'تومان', decimals: 0 },
        shippingAddress: 'پروژه سعادت‌آباد',
        totalWeightKg: new Prisma.Decimal(10000),
        subtotal: new Prisma.Decimal(280000000),
        taxAmount: new Prisma.Decimal(28000000),
        freightAmount: new Prisma.Decimal(5000000),
        grandTotal: new Prisma.Decimal(313000000),
        notes: 'بارگیری از کارخانه',
        weighbridgeSlips: [],
        customer: {
          id: 'cust-1',
          name: 'صنایع ساختمانی سهند',
          nationalId: '10108877665',
          economicCode: null,
          phone: '02122334455',
          address: null,
          city: 'تهران',
        },
        lines: [
          {
            id: 'line-1',
            orderId: '11111111-1111-4111-8111-111111111111',
            productId: 'p-1',
            productName: 'میلگرد ۱۶ اصفهان',
            mill: 'ذوب آهن اصفهان',
            uom: { name: 'کیلوگرم' },
            quantity: new Prisma.Decimal(10000),
            unitPrice: new Prisma.Decimal(28000),
            taxPercent: new Prisma.Decimal(10),
            totalPrice: new Prisma.Decimal(308000000),
          },
        ],
      };

      mockPrisma.saleOrder.findFirst.mockResolvedValue(mockOrder);

      const invoice = await service.getOfficialInvoiceData('SO-1403-0001');

      expect(invoice.invoiceNumber).toBe('SO-1403-0001');
      expect(invoice.currencyCode).toBe('IRT');
      expect(invoice.seller.economicCode).toBe('411567891234');
      expect(invoice.buyer.name).toBe('صنایع ساختمانی سهند');
      expect(invoice.lines).toHaveLength(1);
      expect(invoice.lines[0]?.quantity).toBe('10000');
      expect(invoice.totals.subtotal).toBe('280000000');
      expect(invoice.totals.taxAmount).toBe('28000000');
      expect(invoice.totals.freightAmount).toBe('5000000');
      expect(invoice.totals.grandTotal).toBe('313000000');
      expect(invoice.totals.grandTotalWords).toBe('سیصد و سیزده میلیون تومان ایران');
    });

    it('throws NotFoundException when order is not found', async () => {
      mockPrisma.saleOrder.findFirst.mockResolvedValue(null);

      await expect(service.getOfficialInvoiceData('unknown')).rejects.toThrow(NotFoundException);
    });
  });

  describe('invoice share links', () => {
    it('creates a >=32B random token storing only SHA-256 hash and resolves shared invoice', async () => {
      const now = new Date();
      mockPrisma.saleOrder.findFirst.mockResolvedValue({ id: 'ord-1' });
      mockPrisma.invoiceShareLink.create.mockImplementation(async ({ data }) => ({
        id: data.id,
        saleOrderId: data.saleOrderId,
        tokenHash: data.tokenHash,
        expiresAt: data.expiresAt,
        createdAt: now,
      }));

      const created = await service.createInvoiceShareLink('ord-1', 48, 'user-1');
      expect(created.token.length).toBeGreaterThanOrEqual(43);

      const expectedHash = hashShareToken(created.token);
      expect(mockPrisma.invoiceShareLink.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tokenHash: expectedHash,
          }),
        }),
      );

      mockPrisma.companyProfile.findUnique.mockResolvedValue({
        id: 1,
        name: 'آهن پیشتاز',
        legalName: null,
        nationalId: null,
        registrationNo: null,
        economicCode: null,
        phone: null,
        email: null,
        website: null,
        address: null,
        postalCode: null,
        bankName: null,
        accountNumber: null,
        iban: null,
        defaultCurrencyCode: 'IRT',
        defaultTaxRate: new Prisma.Decimal(10),
        defaultQuoteValidityDays: 1,
        termsAndConditions: null,
        logoFileId: null,
        updatedAt: now,
      });

      mockPrisma.invoiceShareLink.findFirst.mockResolvedValue({
        id: created.id,
        saleOrder: {
          quotationNo: 'SQ-1',
          orderNo: 'SO-1',
          customerName: 'خریدار',
          date: now,
          expiryDate: null,
          currencyCode: 'USD',
          currency: { code: 'USD', name: 'دلار آمریکا', symbol: '$', decimals: 2 },
          subtotal: new Prisma.Decimal('100.00'),
          taxAmount: new Prisma.Decimal('10.00'),
          freightAmount: new Prisma.Decimal('5.00'),
          grandTotal: new Prisma.Decimal('115.00'),
          totalWeightKg: null,
          shippingAddress: null,
          notes: null,
          customer: null,
          lines: [
            {
              productId: 'p-1',
              productName: 'Test Item',
              mill: 'Mill',
              uom: { name: 'شاخه' },
              quantity: new Prisma.Decimal(1),
              unitPrice: new Prisma.Decimal('100.00'),
              taxPercent: new Prisma.Decimal(10),
              totalPrice: new Prisma.Decimal('110.00'),
            },
          ],
          weighbridgeSlips: [],
        },
      });

      const shared = await service.getSharedOfficialInvoice(created.token);
      expect(shared.invoiceNumber).toBe('SO-1');
      expect(shared.totals.grandTotal).toBe('115.00');
    });

    it('returns uniform 404 without hitting DB for malformed/guessed order IDs and revokes links', async () => {
      await expect(service.getSharedOfficialInvoice('SQ-1403-0001')).rejects.toThrow(
        NotFoundException,
      );
      await expect(
        service.getSharedOfficialInvoice('11111111-1111-1111-1111-111111111111'),
      ).rejects.toThrow(NotFoundException);
      expect(mockPrisma.invoiceShareLink.findFirst).not.toHaveBeenCalled();

      const { token } = generateShareToken();
      mockPrisma.invoiceShareLink.findFirst.mockResolvedValue(null);
      await expect(service.getSharedOfficialInvoice(token)).rejects.toThrow(NotFoundException);

      mockPrisma.invoiceShareLink.findUnique.mockResolvedValue({ id: 'share-1', revokedAt: null });
      mockPrisma.invoiceShareLink.update.mockResolvedValue({ id: 'share-1' });
      const res = await service.revokeInvoiceShareLink('share-1');
      expect(res.success).toBe(true);
    });
  });
});
