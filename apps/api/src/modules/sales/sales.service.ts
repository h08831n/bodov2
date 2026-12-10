import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { Prisma, SaleOrder, SaleOrderLine } from '@prisma/client';
import { newId } from '@bodo/utils';
import { TenantPrismaService, TenantTransactionService } from '../../infra/tenancy';
import {
  CreateSaleOrderInput,
  UpdateSaleOrderInput,
  TransitionStageInput,
  SaleOrderListQuery,
  CreateSaleOrderLineInput,
} from '@bodo/contracts';
import {
  calculateDocumentTotals,
  formatDecimalTrimmed,
  formatMoney,
  resolveActiveCurrency,
  toDecimal,
} from '../../common/money';
import { generateShareToken } from '../../common/security/share-token.util';

type SaleOrderLineWithUom = SaleOrderLine & {
  uom?: { id: string; name: string } | null;
};

type SaleOrderWithRelations = SaleOrder & {
  lines?: SaleOrderLineWithUom[];
  currency?: { code: string; symbol: string; decimals: number; name?: string } | null;
  weighbridgeSlips?: Array<{ netWeightKg: Prisma.Decimal; deletedAt: Date | null }>;
};

@Injectable()
export class SalesService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly txService: TenantTransactionService,
  ) {}

  private get prisma() {
    return this.tenantPrisma.client;
  }

  private async validateLinesUnits(lines: CreateSaleOrderLineInput[]): Promise<void> {
    const uomIds = Array.from(new Set(lines.map((l) => l.uomId)));
    const uoms = await this.prisma.uom.findMany({
      where: { id: { in: uomIds }, isActive: true },
      select: { id: true },
    });
    if (uoms.length !== uomIds.length) {
      throw new BadRequestException('یک یا چند واحد اندازه‌گیری در ردیف‌ها معتبر یا فعال نیستند');
    }

    const productIds = Array.from(
      new Set(lines.map((l) => l.productId).filter((id): id is string => Boolean(id))),
    );
    if (productIds.length > 0) {
      const products = await this.prisma.product.findMany({
        where: { id: { in: productIds }, deletedAt: null },
        include: { salesUoms: { select: { uomId: true } } },
      });
      const productMap = new Map(products.map((p) => [p.id, p]));
      for (const line of lines) {
        if (!line.productId) continue;
        const product = productMap.get(line.productId);
        if (!product) {
          throw new BadRequestException(`کالای با شناسه ${line.productId} یافت نشد`);
        }
        const allowed = new Set<string>([
          product.defaultSalesUomId,
          ...product.salesUoms.map((su) => su.uomId),
        ]);
        if (!allowed.has(line.uomId)) {
          throw new BadRequestException(
            `واحد انتخاب‌شده برای کالای «${product.name}» جزو واحدهای مجاز فروش این کالا نیست`,
          );
        }
      }
    }
  }

  private computeExplicitWeightKg(
    explicitOrderWeight: string | number | null | undefined,
    lines?: Array<{ weightKg?: string | number | null }>,
  ): Prisma.Decimal | null {
    if (explicitOrderWeight !== undefined && explicitOrderWeight !== null) {
      return toDecimal(explicitOrderWeight, 'وزن کل');
    }
    if (!lines || lines.length === 0) {
      return null;
    }
    let hasExplicitLineWeight = false;
    let sum = new Prisma.Decimal(0);
    for (const line of lines) {
      if (line.weightKg !== undefined && line.weightKg !== null) {
        hasExplicitLineWeight = true;
        sum = sum.plus(toDecimal(line.weightKg, 'وزن ردیف'));
      }
    }
    return hasExplicitLineWeight ? sum : null;
  }

  async create(data: CreateSaleOrderInput, salesperson?: { id: string; name: string }) {
    return this.txService.run(async () => {
      const currency = await resolveActiveCurrency(this.prisma, data.currencyCode);
      await this.validateLinesUnits(data.lines);

      const quotationNo = await this.getNextSequenceNumber('SALE_QUOTATION', 'SQ');
      const { calculatedLines, subtotal, taxAmount, freightAmount, grandTotal } =
        calculateDocumentTotals(
          data.lines.map((l) => ({
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            taxPercent: l.taxPercent,
          })),
          data.freightAmount ?? '0',
          currency.decimals,
          currency.code,
        );

      const totalWeightKg = this.computeExplicitWeightKg(data.totalWeightKg, data.lines);

      const order = await this.prisma.saleOrder.create({
        data: {
          id: newId(),
          quotationNo,
          customerId: data.customerId,
          customerName: data.customerName,
          stage: 'DRAFT',
          expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
          salespersonId: salesperson?.id ?? null,
          salespersonName: salesperson?.name ?? null,
          currencyCode: currency.code,
          subtotal,
          taxAmount,
          freightAmount,
          grandTotal,
          totalWeightKg,
          shippingAddress: data.shippingAddress ?? null,
          notes: data.notes ?? null,
          lines: {
            create: data.lines.map((line, idx) => {
              const calc = calculatedLines[idx]!;
              return {
                id: newId(),
                productId: line.productId ?? null,
                productName: line.productName,
                mill: line.mill ?? '',
                uomId: line.uomId,
                quantity: calc.quantity,
                unitPrice: calc.unitPrice,
                taxPercent: calc.taxPercent,
                totalPrice: calc.lineTotal,
                weightKg:
                  line.weightKg !== undefined && line.weightKg !== null
                    ? toDecimal(line.weightKg, 'وزن ردیف')
                    : null,
              };
            }),
          },
        },
        include: {
          lines: { include: { uom: { select: { id: true, name: true } } } },
          customer: true,
          currency: { select: { code: true, symbol: true, decimals: true } },
          weighbridgeSlips: {
            where: { deletedAt: null },
            select: { netWeightKg: true, deletedAt: true },
          },
        },
      });

      return this.formatSaleOrder(order);
    });
  }

  async findAll(query: SaleOrderListQuery) {
    const where: Prisma.SaleOrderWhereInput = {
      deletedAt: null,
    };

    if (query.stage) {
      where.stage = query.stage;
    }

    if (query.customerId) {
      where.customerId = query.customerId;
    }

    if (query.currencyCode) {
      where.currencyCode = query.currencyCode;
    }

    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { quotationNo: { contains: s, mode: 'insensitive' } },
        { orderNo: { contains: s, mode: 'insensitive' } },
        { customerName: { contains: s, mode: 'insensitive' } },
      ];
    }

    const items = await this.prisma.saleOrder.findMany({
      where,
      orderBy: { date: 'desc' },
      take: query.limit ?? 50,
      include: {
        lines: { include: { uom: { select: { id: true, name: true } } } },
        currency: { select: { code: true, symbol: true, decimals: true } },
        weighbridgeSlips: {
          where: { deletedAt: null },
          select: { netWeightKg: true, deletedAt: true },
        },
      },
    });

    return items.map((item) => this.formatSaleOrder(item));
  }

  async findById(id: string) {
    const order = await this.prisma.saleOrder.findFirst({
      where: { id, deletedAt: null },
      include: {
        lines: {
          orderBy: { createdAt: 'asc' },
          include: { uom: { select: { id: true, name: true } } },
        },
        customer: true,
        currency: { select: { code: true, symbol: true, decimals: true } },
        weighbridgeSlips: {
          where: { deletedAt: null },
          select: { netWeightKg: true, deletedAt: true },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('پیش‌فاکتور / سفارش مورد نظر یافت نشد');
    }

    return this.formatSaleOrder(order);
  }

  async update(id: string, data: UpdateSaleOrderInput) {
    return this.txService.run(async () => {
      const existing = await this.prisma.saleOrder.findFirst({
        where: { id, deletedAt: null },
        include: {
          lines: true,
          currency: { select: { code: true, symbol: true, decimals: true } },
        },
      });

      if (!existing) {
        throw new NotFoundException('پیش‌فاکتور / سفارش مورد نظر یافت نشد');
      }

      if (existing.stage === 'CONFIRMED' || existing.stage === 'CANCELLED') {
        throw new BadRequestException('سفارش‌های تایید شده یا لغو شده قابل ویرایش مستقیم نیستند');
      }

      // Lock document currency once at least one line exists
      if (
        data.currencyCode !== undefined &&
        data.currencyCode !== existing.currencyCode &&
        existing.lines.length > 0
      ) {
        throw new BadRequestException(
          'تغییر ارز سند پس از ثبت اولین ردیف کالا قفل شده و مجاز نیست',
        );
      }

      const targetCurrencyCode = data.currencyCode ?? existing.currencyCode;
      const currency = await resolveActiveCurrency(this.prisma, targetCurrencyCode);

      let subtotal = existing.subtotal;
      let taxAmount = existing.taxAmount;
      let freightAmount = existing.freightAmount;
      if (data.freightAmount !== undefined) {
        freightAmount = toDecimal(data.freightAmount, 'کرایه حمل');
      }
      let grandTotal = subtotal.plus(taxAmount).plus(freightAmount);
      let totalWeightKg = existing.totalWeightKg;

      if (data.lines && data.lines.length > 0) {
        await this.validateLinesUnits(data.lines);
        const calculated = calculateDocumentTotals(
          data.lines.map((l) => ({
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            taxPercent: l.taxPercent,
          })),
          freightAmount,
          currency.decimals,
          currency.code,
        );
        subtotal = calculated.subtotal;
        taxAmount = calculated.taxAmount;
        grandTotal = calculated.grandTotal;
        totalWeightKg =
          data.totalWeightKg !== undefined
            ? data.totalWeightKg !== null
              ? toDecimal(data.totalWeightKg, 'وزن کل')
              : null
            : this.computeExplicitWeightKg(undefined, data.lines);

        await this.prisma.saleOrderLine.deleteMany({ where: { orderId: id } });
        await this.prisma.saleOrderLine.createMany({
          data: data.lines.map((line, idx) => {
            const calc = calculated.calculatedLines[idx]!;
            return {
              id: newId(),
              orderId: id,
              productId: line.productId ?? null,
              productName: line.productName,
              mill: line.mill ?? '',
              uomId: line.uomId,
              quantity: calc.quantity,
              unitPrice: calc.unitPrice,
              taxPercent: calc.taxPercent,
              totalPrice: calc.lineTotal,
              weightKg:
                line.weightKg !== undefined && line.weightKg !== null
                  ? toDecimal(line.weightKg, 'وزن ردیف')
                  : null,
            };
          }),
        });
      } else if (data.freightAmount !== undefined || data.totalWeightKg !== undefined) {
        const recalc = calculateDocumentTotals(
          existing.lines.map((l) => ({
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            taxPercent: l.taxPercent,
          })),
          freightAmount,
          currency.decimals,
          currency.code,
        );
        subtotal = recalc.subtotal;
        taxAmount = recalc.taxAmount;
        grandTotal = recalc.grandTotal;
        if (data.totalWeightKg !== undefined) {
          totalWeightKg =
            data.totalWeightKg !== null ? toDecimal(data.totalWeightKg, 'وزن کل') : null;
        }
      }

      const updated = await this.prisma.saleOrder.update({
        where: { id },
        data: {
          ...(data.expiryDate !== undefined && {
            expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
          }),
          ...(data.notes !== undefined && { notes: data.notes }),
          ...(data.shippingAddress !== undefined && { shippingAddress: data.shippingAddress }),
          ...(existing.lines.length === 0 &&
            data.currencyCode !== undefined && {
              currencyCode: currency.code,
            }),
          subtotal,
          taxAmount,
          freightAmount,
          grandTotal,
          totalWeightKg,
        },
        include: {
          lines: { include: { uom: { select: { id: true, name: true } } } },
          customer: true,
          currency: { select: { code: true, symbol: true, decimals: true } },
          weighbridgeSlips: {
            where: { deletedAt: null },
            select: { netWeightKg: true, deletedAt: true },
          },
        },
      });

      return this.formatSaleOrder(updated);
    });
  }

  async transitionStage(id: string, data: TransitionStageInput) {
    return this.txService.run(async () => {
      const order = await this.findById(id);

      const updateData: Prisma.SaleOrderUpdateInput = {
        stage: data.stage,
      };

      if (data.stage === 'CONFIRMED' && !order.orderNo) {
        updateData.orderNo = await this.getNextSequenceNumber('SALE_ORDER', 'SO');
      }

      if (data.stage === 'LOST') {
        if (data.lostReasonId) {
          updateData.lostReasonId = data.lostReasonId;
        }
        if (data.lostNotes) {
          updateData.lostNotes = data.lostNotes;
        }
      }

      const updated = await this.prisma.saleOrder.update({
        where: { id },
        data: updateData,
        include: {
          lines: { include: { uom: { select: { id: true, name: true } } } },
          customer: true,
          currency: { select: { code: true, symbol: true, decimals: true } },
          weighbridgeSlips: {
            where: { deletedAt: null },
            select: { netWeightKg: true, deletedAt: true },
          },
        },
      });

      return this.formatSaleOrder(updated);
    });
  }

  async confirmQuotation(id: string) {
    return this.transitionStage(id, { stage: 'CONFIRMED' });
  }

  async createPortalLink(id: string, expiresInHours = 168) {
    const order = await this.prisma.saleOrder.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!order) {
      throw new NotFoundException('پیش‌فاکتور / سفارش مورد نظر یافت نشد');
    }

    const { token, tokenHash } = generateShareToken();
    const expiresAt = new Date(Date.now() + expiresInHours * 3600 * 1000);

    await this.prisma.saleOrder.update({
      where: { id },
      data: {
        portalTokenHash: tokenHash,
        portalTokenExpiresAt: expiresAt,
        portalTokenRevokedAt: null,
      },
    });

    return {
      token,
      expiresAt: expiresAt.toISOString(),
    };
  }

  async revokePortalLink(id: string) {
    const order = await this.prisma.saleOrder.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!order) {
      throw new NotFoundException('پیش‌فاکتور / سفارش مورد نظر یافت نشد');
    }

    await this.prisma.saleOrder.update({
      where: { id },
      data: { portalTokenRevokedAt: new Date() },
    });

    return { success: true };
  }

  async getCurrencyReport(currencyCode?: string) {
    const where: Prisma.SaleOrderWhereInput = {
      deletedAt: null,
      stage: { notIn: ['LOST', 'CANCELLED'] },
      ...(currencyCode ? { currencyCode: currencyCode.toUpperCase() } : {}),
    };

    const orders = await this.prisma.saleOrder.findMany({
      where,
      include: {
        currency: { select: { code: true, name: true, symbol: true, decimals: true } },
      },
    });

    const grouped = new Map<
      string,
      {
        currencyCode: string;
        currencyName: string;
        currencySymbol: string;
        decimals: number;
        orderCount: number;
        subtotal: Prisma.Decimal;
        taxAmount: Prisma.Decimal;
        freightAmount: Prisma.Decimal;
        grandTotal: Prisma.Decimal;
      }
    >();

    for (const order of orders) {
      const code = order.currencyCode;
      const entry = grouped.get(code) ?? {
        currencyCode: code,
        currencyName: order.currency?.name ?? code,
        currencySymbol: order.currency?.symbol ?? code,
        decimals: order.currency?.decimals ?? 0,
        orderCount: 0,
        subtotal: new Prisma.Decimal(0),
        taxAmount: new Prisma.Decimal(0),
        freightAmount: new Prisma.Decimal(0),
        grandTotal: new Prisma.Decimal(0),
      };
      entry.orderCount += 1;
      entry.subtotal = entry.subtotal.plus(order.subtotal);
      entry.taxAmount = entry.taxAmount.plus(order.taxAmount);
      entry.freightAmount = entry.freightAmount.plus(order.freightAmount);
      entry.grandTotal = entry.grandTotal.plus(order.grandTotal);
      grouped.set(code, entry);
    }

    return Array.from(grouped.values()).map((g) => ({
      currencyCode: g.currencyCode,
      currencyName: g.currencyName,
      currencySymbol: g.currencySymbol,
      orderCount: g.orderCount,
      subtotal: formatMoney(g.subtotal, g.decimals),
      taxAmount: formatMoney(g.taxAmount, g.decimals),
      freightAmount: formatMoney(g.freightAmount, g.decimals),
      grandTotal: formatMoney(g.grandTotal, g.decimals),
    }));
  }

  private async getNextSequenceNumber(code: string, prefix: string): Promise<string> {
    let year = '1403';
    try {
      const parts = new Intl.DateTimeFormat('en-US-u-ca-persian', {
        year: 'numeric',
      }).formatToParts(new Date());
      const yearPart = parts.find((p) => p.type === 'year')?.value;
      if (yearPart) {
        year = yearPart.replace(/\D/g, '');
      }
    } catch {
      year = '1403';
    }

    const sequence = await this.prisma.sequence.findUnique({ where: { code } });

    let nextVal = 1n;
    if (sequence) {
      nextVal = sequence.nextValue + 1n;
      await this.prisma.sequence.update({
        where: { code },
        data: { nextValue: nextVal },
      });
    } else {
      await this.prisma.sequence.create({
        data: {
          id: newId(),
          code,
          prefix,
          nextValue: 2n,
        },
      });
    }

    const seqStr = String(nextVal).padStart(4, '0');
    return `${prefix}-${year}-${seqStr}`;
  }

  private formatSaleOrder(order: SaleOrderWithRelations) {
    const decimals = order.currency?.decimals ?? 0;

    let effectiveWeightKg: Prisma.Decimal | null = order.totalWeightKg;
    if (order.weighbridgeSlips && order.weighbridgeSlips.length > 0) {
      let wbSum = new Prisma.Decimal(0);
      for (const slip of order.weighbridgeSlips) {
        if (!slip.deletedAt) {
          wbSum = wbSum.plus(slip.netWeightKg);
        }
      }
      if (wbSum.gt(0)) {
        effectiveWeightKg = wbSum;
      }
    }

    return {
      id: order.id,
      quotationNo: order.quotationNo,
      orderNo: order.orderNo,
      customerId: order.customerId,
      customerName: order.customerName,
      stage: order.stage,
      date: order.date instanceof Date ? order.date.toISOString() : order.date,
      expiryDate: order.expiryDate
        ? order.expiryDate instanceof Date
          ? order.expiryDate.toISOString()
          : order.expiryDate
        : null,
      salespersonId: order.salespersonId,
      salespersonName: order.salespersonName,
      currencyCode: order.currencyCode,
      currencySymbol: order.currency?.symbol,
      subtotal: formatMoney(order.subtotal, decimals),
      taxAmount: formatMoney(order.taxAmount, decimals),
      freightAmount: formatMoney(order.freightAmount, decimals),
      grandTotal: formatMoney(order.grandTotal, decimals),
      totalWeightKg: formatDecimalTrimmed(effectiveWeightKg),
      shippingAddress: order.shippingAddress,
      hasPortalLink: Boolean(order.portalTokenHash && !order.portalTokenRevokedAt),
      lostReasonId: order.lostReasonId,
      lostNotes: order.lostNotes,
      notes: order.notes,
      lines: order.lines?.map((line) => ({
        id: line.id,
        orderId: line.orderId,
        productId: line.productId,
        productName: line.productName,
        mill: line.mill,
        uomId: line.uomId,
        uomName: line.uom?.name,
        quantity: line.quantity.toString(),
        unitPrice: formatMoney(line.unitPrice, decimals),
        taxPercent: line.taxPercent.toString(),
        totalPrice: formatMoney(line.totalPrice, decimals),
        weightKg: formatDecimalTrimmed(line.weightKg),
        allocatedQuantity: line.allocatedQuantity.toString(),
        createdAt: line.createdAt instanceof Date ? line.createdAt.toISOString() : line.createdAt,
        updatedAt: line.updatedAt instanceof Date ? line.updatedAt.toISOString() : line.updatedAt,
      })),
      createdAt: order.createdAt instanceof Date ? order.createdAt.toISOString() : order.createdAt,
      updatedAt: order.updatedAt instanceof Date ? order.updatedAt.toISOString() : order.updatedAt,
      deletedAt: order.deletedAt
        ? order.deletedAt instanceof Date
          ? order.deletedAt.toISOString()
          : order.deletedAt
        : null,
    };
  }
}
