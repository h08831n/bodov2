import { PortalService } from '../portal.service';
import { TenantPrismaService } from '../../../infra/tenancy';
import { Prisma } from '@prisma/client';
import { NotFoundException } from '@nestjs/common';
import { generateShareToken, hashShareToken } from '../../../common/security/share-token.util';

describe('PortalService', () => {
  let service: PortalService;
  let mockPrisma: {
    saleOrder: {
      findFirst: jest.Mock;
    };
    companyProfile: {
      findUnique: jest.Mock;
    };
  };
  let mockTenantPrisma: TenantPrismaService;

  beforeEach(() => {
    mockPrisma = {
      saleOrder: {
        findFirst: jest.fn(),
      },
      companyProfile: {
        findUnique: jest.fn().mockResolvedValue({
          name: 'آهن و فولاد پیشتاز',
          phone: '02154019000',
          address: 'تهران، بازار آهن شادآباد',
        }),
      },
    };

    mockTenantPrisma = {
      client: mockPrisma,
    } as unknown as TenantPrismaService;

    service = new PortalService(mockTenantPrisma);
  });

  describe('getOrderByToken', () => {
    it('resolves order via SHA-256 hashed >=32B token and returns minimal fields without internal IDs', async () => {
      const now = new Date();
      const { token, tokenHash } = generateShareToken();

      const mockOrder = {
        id: '11111111-1111-1111-1111-111111111111',
        quotationNo: 'SQ-1403-0001',
        orderNo: 'SO-1403-0001',
        stage: 'CONFIRMED',
        customerId: 'cust-secret-id',
        customerName: 'شرکت سازه گستر البرز',
        date: now,
        expiryDate: now,
        shippingAddress: 'تهران، پروژه خلیج فارس، کارگاه ساختمانی',
        currencyCode: 'IRT',
        currency: { code: 'IRT', symbol: 'تومان', decimals: 0 },
        totalWeightKg: new Prisma.Decimal(25000),
        subtotal: new Prisma.Decimal(700000000),
        taxAmount: new Prisma.Decimal(70000000),
        freightAmount: new Prisma.Decimal(15000000),
        grandTotal: new Prisma.Decimal(785000000),
        notes: 'تخلیه بار بر عهده خریدار است',
        portalTokenHash: tokenHash,
        weighbridgeSlips: [],
        lines: [
          {
            id: '22222222-2222-2222-2222-222222222222',
            productName: 'تیرآهن ۱۸ ذوب آهن اصفهان',
            mill: 'ذوب آهن اصفهان',
            uom: { name: 'شاخه' },
            quantity: new Prisma.Decimal(100),
            unitPrice: new Prisma.Decimal(7000000),
            taxPercent: new Prisma.Decimal(10),
            totalPrice: new Prisma.Decimal(770000000),
          },
        ],
      };

      mockPrisma.saleOrder.findFirst.mockResolvedValue(mockOrder);

      const result = await service.getOrderByToken(token);

      expect(mockPrisma.saleOrder.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deletedAt: null,
            portalTokenHash: hashShareToken(token),
            portalTokenRevokedAt: null,
          }),
        }),
      );

      // Minimal fields with zero internal database IDs leaked
      expect((result as Record<string, unknown>)['id']).toBeUndefined();
      expect((result as Record<string, unknown>)['customerId']).toBeUndefined();
      expect(result.quotationNo).toBe('SQ-1403-0001');
      expect(result.orderNo).toBe('SO-1403-0001');
      expect(result.stage).toBe('CONFIRMED');
      expect(result.currencyCode).toBe('IRT');
      expect(result.totalWeightKg).toBe('25000');
      expect(result.subtotal).toBe('700000000');
      expect(result.taxAmount).toBe('70000000');
      expect(result.freightAmount).toBe('15000000');
      expect(result.grandTotal).toBe('785000000');
      expect(result.lines).toHaveLength(1);
      expect(result.lines[0]!.uomName).toBe('شاخه');
      expect(result.lines[0]!.unitPrice).toBe('7000000');
      expect(result.companyInfo?.name).toBe('آهن و فولاد پیشتاز');
    });

    it('returns uniform 404 without querying DB on short or guessed identifiers', async () => {
      await expect(service.getOrderByToken('SQ-1403-0001')).rejects.toThrow(NotFoundException);
      await expect(service.getOrderByToken('11111111-1111-1111-1111-111111111111')).rejects.toThrow(
        NotFoundException,
      );
      expect(mockPrisma.saleOrder.findFirst).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when token is unknown, expired, or revoked', async () => {
      const { token } = generateShareToken();
      mockPrisma.saleOrder.findFirst.mockResolvedValue(null);

      await expect(service.getOrderByToken(token)).rejects.toThrow(NotFoundException);
    });
  });
});
