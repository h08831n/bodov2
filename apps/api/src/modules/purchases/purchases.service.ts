import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import {
  Prisma,
  PurchaseOrder,
  PurchaseOrderLine,
  PurchaseSaleAllocation,
  SourcingInquiry,
  SourcingInquiryLine,
} from '@prisma/client';
import { newId } from '@bodo/utils';
import { TenantPrismaService, TenantTransactionService } from '../../infra/tenancy';
import {
  CreatePurchaseOrderInput,
  UpdatePurchaseOrderInput,
  TransitionPurchaseStageInput,
  PurchaseOrderListQuery,
  CreateAllocationInput,
  CreateSourcingInquiryInput,
  SourcingInquiryListQuery,
} from '@bodo/contracts';
import {
  assertCurrencyPrecision,
  calculateDocumentTotals,
  formatDecimalTrimmed,
  formatMoney,
  resolveActiveCurrency,
  toDecimal,
} from '../../common/money';

type PurchaseOrderLineWithRelations = PurchaseOrderLine & {
  uom?: { id: string; name: string } | null;
  allocations?: Array<
    PurchaseSaleAllocation & {
      saleOrderLine?: {
        id?: string;
        productName?: string;
        quantity?: Prisma.Decimal;
        allocatedQuantity?: Prisma.Decimal;
        order?: {
          id: string;
          quotationNo: string;
          orderNo: string | null;
          customerName: string;
        };
      };
    }
  >;
};

type PurchaseOrderWithRelations = PurchaseOrder & {
  lines?: PurchaseOrderLineWithRelations[];
  currency?: { code: string; symbol: string; decimals: number } | null;
  vendor?: { id: string; name: string };
  inquiry?: SourcingInquiry | null;
};

@Injectable()
export class PurchasesService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly txService: TenantTransactionService,
  ) {}

  private get prisma() {
    return this.tenantPrisma.client;
  }

  private async validateUoms(uomIds: string[]): Promise<void> {
    const uniqueIds = Array.from(new Set(uomIds));
    const uoms = await this.prisma.uom.findMany({
      where: { id: { in: uniqueIds }, isActive: true },
      select: { id: true },
    });
    if (uoms.length !== uniqueIds.length) {
      throw new BadRequestException('یک یا چند واحد اندازه‌گیری انتخاب‌شده معتبر یا فعال نیستند');
    }
  }

  private computeExplicitWeightKg(
    explicitWeight: string | number | null | undefined,
    lines?: Array<{ weightKg?: string | number | null }>,
  ): Prisma.Decimal | null {
    if (explicitWeight !== undefined && explicitWeight !== null) {
      return toDecimal(explicitWeight, 'وزن کل');
    }
    if (!lines || lines.length === 0) return null;
    let hasWeight = false;
    let sum = new Prisma.Decimal(0);
    for (const l of lines) {
      if (l.weightKg !== undefined && l.weightKg !== null) {
        hasWeight = true;
        sum = sum.plus(toDecimal(l.weightKg, 'وزن ردیف'));
      }
    }
    return hasWeight ? sum : null;
  }

  // ───────────── Purchase Orders & RFQ ─────────────

  async create(data: CreatePurchaseOrderInput, buyer?: { id: string; name: string }) {
    return this.txService.run(async () => {
      const currency = await resolveActiveCurrency(this.prisma, data.currencyCode);
      await this.validateUoms(data.lines.map((l) => l.uomId));

      const orderNo = await this.getNextSequenceNumber('PURCHASE_ORDER', 'PO');
      const { calculatedLines, subtotal, taxAmount, grandTotal } = calculateDocumentTotals(
        data.lines.map((l) => ({
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          taxPercent: l.taxPercent,
        })),
        '0',
        currency.decimals,
        currency.code,
      );

      const totalWeightKg = this.computeExplicitWeightKg(data.totalWeightKg, data.lines);

      const order = await this.prisma.purchaseOrder.create({
        data: {
          id: newId(),
          orderNo,
          vendorId: data.vendorId,
          vendorName: data.vendorName,
          stage: 'RFQ',
          deliveryDate: data.deliveryDate ? new Date(data.deliveryDate) : null,
          buyerId: buyer?.id ?? null,
          buyerName: buyer?.name ?? null,
          currencyCode: currency.code,
          inquiryId: data.inquiryId ?? null,
          notes: data.notes ?? null,
          subtotal,
          taxAmount,
          grandTotal,
          totalWeightKg,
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
          currency: { select: { code: true, symbol: true, decimals: true } },
          vendor: true,
        },
      });

      return this.formatPurchaseOrder(order);
    });
  }

  async findAll(query: PurchaseOrderListQuery) {
    const where: Prisma.PurchaseOrderWhereInput = {
      deletedAt: null,
    };

    if (query.stage) where.stage = query.stage;
    if (query.vendorId) where.vendorId = query.vendorId;
    if (query.inquiryId) where.inquiryId = query.inquiryId;
    if (query.currencyCode) where.currencyCode = query.currencyCode;

    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { orderNo: { contains: s, mode: 'insensitive' } },
        { vendorName: { contains: s, mode: 'insensitive' } },
      ];
    }

    const items = await this.prisma.purchaseOrder.findMany({
      where,
      orderBy: { date: 'desc' },
      take: query.limit ?? 50,
      include: {
        lines: { include: { uom: { select: { id: true, name: true } } } },
        currency: { select: { code: true, symbol: true, decimals: true } },
        vendor: true,
      },
    });

    return items.map((item) => this.formatPurchaseOrder(item));
  }

  async findById(id: string) {
    const order = await this.prisma.purchaseOrder.findFirst({
      where: { id, deletedAt: null },
      include: {
        lines: {
          include: {
            uom: { select: { id: true, name: true } },
            allocations: {
              include: {
                saleOrderLine: { include: { order: true } },
              },
            },
          },
        },
        currency: { select: { code: true, symbol: true, decimals: true } },
        vendor: true,
        inquiry: true,
      },
    });

    if (!order) {
      throw new NotFoundException('سفارش خرید یا استعلام مورد نظر یافت نشد');
    }

    return this.formatPurchaseOrder(order);
  }

  async update(id: string, data: UpdatePurchaseOrderInput) {
    return this.txService.run(async () => {
      const existing = await this.prisma.purchaseOrder.findFirst({
        where: { id, deletedAt: null },
        include: { lines: true },
      });

      if (!existing) {
        throw new NotFoundException('سفارش خرید مورد نظر یافت نشد');
      }

      if (existing.stage === 'DONE' || existing.stage === 'CANCELLED') {
        throw new BadRequestException('سفارش خرید نهایی‌شده یا لغو‌شده قابل ویرایش نیست');
      }

      if (
        data.currencyCode !== undefined &&
        data.currencyCode !== existing.currencyCode &&
        existing.lines.length > 0
      ) {
        throw new BadRequestException('تغییر ارز سفارش خرید پس از ثبت اولین ردیف کالا مجاز نیست');
      }

      const targetCurrencyCode = data.currencyCode ?? existing.currencyCode;
      const currency = await resolveActiveCurrency(this.prisma, targetCurrencyCode);

      let subtotal = existing.subtotal;
      let taxAmount = existing.taxAmount;
      let grandTotal = existing.grandTotal;
      let totalWeightKg = existing.totalWeightKg;

      if (data.lines && data.lines.length > 0) {
        await this.validateUoms(data.lines.map((l) => l.uomId));
        const calculated = calculateDocumentTotals(
          data.lines.map((l) => ({
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            taxPercent: l.taxPercent,
          })),
          '0',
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

        await this.prisma.purchaseOrderLine.deleteMany({ where: { orderId: id } });
        await this.prisma.purchaseOrderLine.createMany({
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
      } else if (data.totalWeightKg !== undefined) {
        totalWeightKg =
          data.totalWeightKg !== null ? toDecimal(data.totalWeightKg, 'وزن کل') : null;
      }

      const updated = await this.prisma.purchaseOrder.update({
        where: { id },
        data: {
          deliveryDate:
            data.deliveryDate !== undefined
              ? data.deliveryDate
                ? new Date(data.deliveryDate)
                : null
              : undefined,
          notes: data.notes !== undefined ? data.notes : undefined,
          ...(existing.lines.length === 0 &&
            data.currencyCode !== undefined && {
              currencyCode: currency.code,
            }),
          subtotal,
          taxAmount,
          grandTotal,
          totalWeightKg,
          version: { increment: 1 },
        },
        include: {
          lines: { include: { uom: { select: { id: true, name: true } } } },
          currency: { select: { code: true, symbol: true, decimals: true } },
          vendor: true,
        },
      });

      return this.formatPurchaseOrder(updated);
    });
  }

  async transitionStage(id: string, data: TransitionPurchaseStageInput) {
    const existing = await this.prisma.purchaseOrder.findFirst({
      where: { id, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException('سفارش خرید مورد نظر یافت نشد');
    }

    const currentStage = existing.stage;
    const nextStage = data.stage;

    const allowedTransitions: Record<string, string[]> = {
      RFQ: ['RFQ_SENT', 'PURCHASE_ORDER', 'CANCELLED'],
      RFQ_SENT: ['PURCHASE_ORDER', 'CANCELLED'],
      PURCHASE_ORDER: ['DONE', 'CANCELLED'],
      DONE: [],
      CANCELLED: ['RFQ'],
    };

    if (!allowedTransitions[currentStage]?.includes(nextStage)) {
      throw new BadRequestException(`تغییر مرحله از ${currentStage} به ${nextStage} مجاز نیست`);
    }

    const updated = await this.prisma.purchaseOrder.update({
      where: { id },
      data: {
        stage: nextStage,
        version: { increment: 1 },
      },
      include: {
        lines: { include: { uom: { select: { id: true, name: true } } } },
        currency: { select: { code: true, symbol: true, decimals: true } },
        vendor: true,
      },
    });

    return this.formatPurchaseOrder(updated);
  }

  // ───────────── Purchase-Sale Allocation ─────────────

  async allocate(data: CreateAllocationInput) {
    return this.txService.run(async () => {
      const saleLine = await this.prisma.saleOrderLine.findUnique({
        where: { id: data.saleOrderLineId },
        include: { order: true },
      });
      if (!saleLine) {
        throw new NotFoundException('ردیف سفارش فروش یافت نشد');
      }

      const purchaseLine = await this.prisma.purchaseOrderLine.findUnique({
        where: { id: data.purchaseOrderLineId },
        include: { order: true },
      });
      if (!purchaseLine) {
        throw new NotFoundException('ردیف سفارش خرید یافت نشد');
      }

      const saleRemaining = saleLine.quantity.minus(saleLine.allocatedQuantity);
      const purchaseRemaining = purchaseLine.quantity.minus(purchaseLine.allocatedQuantity);
      const reqAllocQty = toDecimal(data.allocatedQuantity, 'مقدار تخصیص');

      if (reqAllocQty.lte(0)) {
        throw new BadRequestException('مقدار تخصیص باید بزرگتر از صفر باشد');
      }

      if (reqAllocQty.gt(saleRemaining)) {
        throw new BadRequestException(
          `مقدار تخصیص درخواستی (${reqAllocQty.toString()}) بیشتر از مقدار باقی‌مانده سفارش فروش (${saleRemaining.toString()}) است`,
        );
      }

      if (reqAllocQty.gt(purchaseRemaining)) {
        throw new BadRequestException(
          `مقدار تخصیص درخواستی (${reqAllocQty.toString()}) بیشتر از موجودی تخصیص‌نیافته سفارش خرید (${purchaseRemaining.toString()}) است`,
        );
      }

      const allocation = await this.prisma.purchaseSaleAllocation.create({
        data: {
          id: newId(),
          saleOrderLineId: data.saleOrderLineId,
          purchaseOrderLineId: data.purchaseOrderLineId,
          allocatedQuantity: reqAllocQty,
          status: 'COMMITTED',
          notes: data.notes ?? null,
        },
        include: {
          saleOrderLine: { include: { order: true } },
          purchaseOrderLine: { include: { order: true } },
        },
      });

      await this.prisma.saleOrderLine.update({
        where: { id: data.saleOrderLineId },
        data: { allocatedQuantity: { increment: reqAllocQty } },
      });

      await this.prisma.purchaseOrderLine.update({
        where: { id: data.purchaseOrderLineId },
        data: { allocatedQuantity: { increment: reqAllocQty } },
      });

      return this.formatAllocation(allocation);
    });
  }

  async releaseAllocation(id: string, notes?: string) {
    return this.txService.run(async () => {
      const allocation = await this.prisma.purchaseSaleAllocation.findUnique({ where: { id } });

      if (!allocation) {
        throw new NotFoundException('تخصیص مورد نظر یافت نشد');
      }

      if (allocation.status === 'RELEASED') {
        throw new BadRequestException('این تخصیص قبلاً آزاد شده است');
      }

      const allocatedQty = allocation.allocatedQuantity;

      const updated = await this.prisma.purchaseSaleAllocation.update({
        where: { id },
        data: {
          status: 'RELEASED',
          notes: notes ? `${allocation.notes ?? ''} [لغو: ${notes}]` : allocation.notes,
        },
        include: {
          saleOrderLine: { include: { order: true } },
          purchaseOrderLine: { include: { order: true } },
        },
      });

      await this.prisma.saleOrderLine.update({
        where: { id: allocation.saleOrderLineId },
        data: { allocatedQuantity: { decrement: allocatedQty } },
      });

      await this.prisma.purchaseOrderLine.update({
        where: { id: allocation.purchaseOrderLineId },
        data: { allocatedQuantity: { decrement: allocatedQty } },
      });

      return this.formatAllocation(updated);
    });
  }

  async findAllAllocations(saleOrderLineId?: string, purchaseOrderLineId?: string) {
    const where: Prisma.PurchaseSaleAllocationWhereInput = {};
    if (saleOrderLineId) where.saleOrderLineId = saleOrderLineId;
    if (purchaseOrderLineId) where.purchaseOrderLineId = purchaseOrderLineId;

    const items = await this.prisma.purchaseSaleAllocation.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        saleOrderLine: { include: { order: true } },
        purchaseOrderLine: { include: { order: true } },
      },
    });

    return items.map((item) => this.formatAllocation(item));
  }

  // ───────────── Sourcing Inquiries ─────────────

  async createInquiry(data: CreateSourcingInquiryInput) {
    return this.txService.run(async () => {
      const currency = await resolveActiveCurrency(this.prisma, data.currencyCode);
      await this.validateUoms(data.lines.map((l) => l.uomId));
      const inquiryNo = await this.getNextSequenceNumber('SOURCING_INQUIRY', 'INQ');

      for (const l of data.lines) {
        if (l.targetPrice !== undefined) {
          const tp = toDecimal(l.targetPrice, 'قیمت هدف');
          assertCurrencyPrecision(tp, currency.decimals, currency.code, 'قیمت هدف');
        }
      }

      const inquiry = await this.prisma.sourcingInquiry.create({
        data: {
          id: newId(),
          inquiryNo,
          title: data.title,
          saleOrderId: data.saleOrderId ?? null,
          currencyCode: currency.code,
          notes: data.notes ?? null,
          stage: 'OPEN',
          lines: {
            create: data.lines.map((l) => ({
              id: newId(),
              productId: l.productId ?? null,
              productName: l.productName,
              mill: l.mill ?? '',
              uomId: l.uomId,
              quantity: toDecimal(l.quantity, 'مقدار'),
              targetPrice:
                l.targetPrice !== undefined ? toDecimal(l.targetPrice, 'قیمت هدف') : null,
            })),
          },
        },
        include: {
          lines: { include: { uom: { select: { id: true, name: true } } } },
          currency: { select: { decimals: true } },
          orders: {
            include: { currency: { select: { code: true, symbol: true, decimals: true } } },
          },
        },
      });

      return this.formatInquiry(inquiry);
    });
  }

  async findAllInquiries(query: SourcingInquiryListQuery) {
    const where: Prisma.SourcingInquiryWhereInput = { deletedAt: null };
    if (query.stage) where.stage = query.stage;
    if (query.currencyCode) where.currencyCode = query.currencyCode;

    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { inquiryNo: { contains: s, mode: 'insensitive' } },
        { title: { contains: s, mode: 'insensitive' } },
      ];
    }

    const items = await this.prisma.sourcingInquiry.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: query.limit ?? 50,
      include: {
        lines: { include: { uom: { select: { id: true, name: true } } } },
        currency: { select: { decimals: true } },
        orders: { include: { currency: { select: { code: true, symbol: true, decimals: true } } } },
      },
    });

    return items.map((i) => this.formatInquiry(i));
  }

  async findInquiryById(id: string) {
    const item = await this.prisma.sourcingInquiry.findFirst({
      where: { id, deletedAt: null },
      include: {
        lines: { include: { uom: { select: { id: true, name: true } } } },
        currency: { select: { decimals: true } },
        orders: {
          include: {
            lines: { include: { uom: { select: { id: true, name: true } } } },
            currency: { select: { code: true, symbol: true, decimals: true } },
            vendor: true,
          },
        },
      },
    });

    if (!item) {
      throw new NotFoundException('استعلام خرید مورد نظر یافت نشد');
    }

    return this.formatInquiry(item);
  }

  private async getNextSequenceNumber(code: string, prefix: string): Promise<string> {
    const year = new Date().getFullYear();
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

    const seqStr = String(nextVal).padStart(5, '0');
    return `${prefix}-${year}-${seqStr}`;
  }

  private formatPurchaseOrder(order: PurchaseOrderWithRelations) {
    const decimals = order.currency?.decimals ?? 0;

    return {
      id: order.id,
      orderNo: order.orderNo,
      vendorId: order.vendorId,
      vendorName: order.vendorName,
      stage: order.stage,
      date: order.date instanceof Date ? order.date.toISOString() : order.date,
      deliveryDate: order.deliveryDate
        ? order.deliveryDate instanceof Date
          ? order.deliveryDate.toISOString()
          : order.deliveryDate
        : null,
      buyerId: order.buyerId,
      buyerName: order.buyerName,
      currencyCode: order.currencyCode,
      currencySymbol: order.currency?.symbol,
      subtotal: formatMoney(order.subtotal, decimals),
      taxAmount: formatMoney(order.taxAmount, decimals),
      grandTotal: formatMoney(order.grandTotal, decimals),
      totalWeightKg: formatDecimalTrimmed(order.totalWeightKg),
      inquiryId: order.inquiryId,
      notes: order.notes,
      version: order.version,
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
        receivedQuantity: line.receivedQuantity.toString(),
        createdAt: line.createdAt instanceof Date ? line.createdAt.toISOString() : line.createdAt,
        updatedAt: line.updatedAt instanceof Date ? line.updatedAt.toISOString() : line.updatedAt,
        allocations: line.allocations?.map((a) => this.formatAllocation(a)),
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

  private formatAllocation(
    alloc: PurchaseSaleAllocation & {
      saleOrderLine?: {
        id?: string;
        productName?: string;
        quantity?: Prisma.Decimal | number;
        allocatedQuantity?: Prisma.Decimal | number;
        order?: { id: string; quotationNo: string; orderNo: string | null; customerName: string };
      };
      purchaseOrderLine?: {
        id?: string;
        productName?: string;
        quantity?: Prisma.Decimal | number;
        allocatedQuantity?: Prisma.Decimal | number;
        order?: { id: string; orderNo: string; vendorName: string };
      };
    },
  ) {
    return {
      id: alloc.id,
      saleOrderLineId: alloc.saleOrderLineId,
      purchaseOrderLineId: alloc.purchaseOrderLineId,
      allocatedQuantity: alloc.allocatedQuantity.toString(),
      status: alloc.status,
      notes: alloc.notes,
      version: alloc.version,
      createdAt: alloc.createdAt instanceof Date ? alloc.createdAt.toISOString() : alloc.createdAt,
      updatedAt: alloc.updatedAt instanceof Date ? alloc.updatedAt.toISOString() : alloc.updatedAt,
      saleOrderLine: alloc.saleOrderLine
        ? {
            id: alloc.saleOrderLine.id ?? '',
            productName: alloc.saleOrderLine.productName ?? '',
            quantity: String(alloc.saleOrderLine.quantity ?? '0'),
            allocatedQuantity: String(alloc.saleOrderLine.allocatedQuantity ?? '0'),
            order: alloc.saleOrderLine.order,
          }
        : undefined,
      purchaseOrderLine: alloc.purchaseOrderLine
        ? {
            id: alloc.purchaseOrderLine.id ?? '',
            productName: alloc.purchaseOrderLine.productName ?? '',
            quantity: String(alloc.purchaseOrderLine.quantity ?? '0'),
            allocatedQuantity: String(alloc.purchaseOrderLine.allocatedQuantity ?? '0'),
            order: alloc.purchaseOrderLine.order,
          }
        : undefined,
    };
  }

  private formatInquiry(
    inq: SourcingInquiry & {
      lines?: Array<SourcingInquiryLine & { uom?: { id: string; name: string } | null }>;
      currency?: { decimals: number } | null;
      orders?: PurchaseOrderWithRelations[];
    },
  ) {
    const decimals = inq.currency?.decimals ?? 0;
    return {
      id: inq.id,
      inquiryNo: inq.inquiryNo,
      title: inq.title,
      stage: inq.stage,
      saleOrderId: inq.saleOrderId,
      currencyCode: inq.currencyCode,
      notes: inq.notes,
      lines: inq.lines?.map((l) => ({
        id: l.id,
        inquiryId: l.inquiryId,
        productId: l.productId,
        productName: l.productName,
        mill: l.mill,
        uomId: l.uomId,
        uomName: l.uom?.name,
        quantity: l.quantity.toString(),
        targetPrice: l.targetPrice !== null ? formatMoney(l.targetPrice, decimals) : null,
        createdAt: l.createdAt instanceof Date ? l.createdAt.toISOString() : l.createdAt,
        updatedAt: l.updatedAt instanceof Date ? l.updatedAt.toISOString() : l.updatedAt,
      })),
      orders: inq.orders?.map((o) => this.formatPurchaseOrder(o)),
      createdAt: inq.createdAt instanceof Date ? inq.createdAt.toISOString() : inq.createdAt,
      updatedAt: inq.updatedAt instanceof Date ? inq.updatedAt.toISOString() : inq.updatedAt,
      deletedAt: inq.deletedAt
        ? inq.deletedAt instanceof Date
          ? inq.deletedAt.toISOString()
          : inq.deletedAt
        : null,
    };
  }
}
