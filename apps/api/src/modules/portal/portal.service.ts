import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TenantPrismaService } from '../../infra/tenancy';
import { formatDecimalTrimmed, formatMoney } from '../../common/money';
import { hashShareToken, isPlausibleShareToken } from '../../common/security/share-token.util';

@Injectable()
export class PortalService {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  private get prisma() {
    return this.tenantPrisma.client;
  }

  /**
   * Resolves a customer-facing order strictly by cryptographically random portal token (>=32 bytes).
   * Returns a uniform 404 for any malformed, unknown, expired, or revoked token,
   * and returns only minimal fields with zero internal database IDs.
   */
  async getOrderByToken(rawToken: string) {
    if (!isPlausibleShareToken(rawToken)) {
      throw new NotFoundException('پیش‌فاکتور یا سفارش مورد نظر یافت نشد');
    }

    const tokenHash = hashShareToken(rawToken);
    const now = new Date();

    const order = await this.prisma.saleOrder.findFirst({
      where: {
        deletedAt: null,
        portalTokenHash: tokenHash,
        portalTokenRevokedAt: null,
        OR: [{ portalTokenExpiresAt: null }, { portalTokenExpiresAt: { gt: now } }],
      },
      include: {
        lines: {
          orderBy: { createdAt: 'asc' },
          include: { uom: { select: { name: true } } },
        },
        currency: { select: { code: true, symbol: true, decimals: true } },
        weighbridgeSlips: { where: { deletedAt: null }, select: { netWeightKg: true } },
      },
    });

    if (!order) {
      throw new NotFoundException('پیش‌فاکتور یا سفارش مورد نظر یافت نشد');
    }

    const profile = await this.prisma.companyProfile.findUnique({
      where: { id: 1 },
      select: { name: true, phone: true, address: true },
    });

    const decimals = order.currency?.decimals ?? 0;

    let effectiveWeightKg: Prisma.Decimal | null = order.totalWeightKg;
    if (order.weighbridgeSlips.length > 0) {
      let wbSum = new Prisma.Decimal(0);
      for (const slip of order.weighbridgeSlips) {
        wbSum = wbSum.plus(slip.netWeightKg);
      }
      if (wbSum.gt(0)) {
        effectiveWeightKg = wbSum;
      }
    }

    return {
      quotationNo: order.quotationNo,
      orderNo: order.orderNo,
      stage: order.stage,
      customerName: order.customerName,
      date: order.date instanceof Date ? order.date.toISOString() : order.date,
      expiryDate: order.expiryDate
        ? order.expiryDate instanceof Date
          ? order.expiryDate.toISOString()
          : order.expiryDate
        : null,
      shippingAddress: order.shippingAddress,
      currencyCode: order.currencyCode,
      currencySymbol: order.currency?.symbol ?? order.currencyCode,
      totalWeightKg: formatDecimalTrimmed(effectiveWeightKg),
      subtotal: formatMoney(order.subtotal, decimals),
      taxAmount: formatMoney(order.taxAmount, decimals),
      freightAmount: formatMoney(order.freightAmount, decimals),
      grandTotal: formatMoney(order.grandTotal, decimals),
      notes: order.notes,
      lines: order.lines.map((line) => ({
        productName: line.productName,
        mill: line.mill,
        uomName: line.uom?.name ?? '',
        quantity: line.quantity.toString(),
        unitPrice: formatMoney(line.unitPrice, decimals),
        taxPercent: line.taxPercent.toString(),
        totalPrice: formatMoney(line.totalPrice, decimals),
      })),
      companyInfo: {
        name: profile?.name || '',
        phone: profile?.phone || undefined,
        address: profile?.address || undefined,
      },
    };
  }
}
