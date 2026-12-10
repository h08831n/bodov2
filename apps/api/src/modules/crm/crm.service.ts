import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { Prisma, CrmLead } from '@prisma/client';
import { newId } from '@bodo/utils';
import { TenantPrismaService, TenantTransactionService } from '../../infra/tenancy';
import { SalesService } from '../sales';
import {
  CreateCrmLeadInput,
  UpdateCrmLeadInput,
  TransitionCrmStageInput,
  CrmLeadListQuery,
} from '@bodo/contracts';
import {
  assertCurrencyPrecision,
  formatDecimalTrimmed,
  formatMoney,
  resolveActiveCurrency,
  toDecimal,
} from '../../common/money';

type CrmLeadWithRelations = CrmLead & {
  contact?: { id: string; name: string } | null;
  currency?: { code: string; name: string; symbol: string; decimals: number } | null;
  saleOrder?: {
    id: string;
    quotationNo: string;
    orderNo: string | null;
    stage: string;
    currencyCode: string;
  } | null;
};

@Injectable()
export class CrmService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly txService: TenantTransactionService,
    private readonly salesService: SalesService,
  ) {}

  private get prisma() {
    return this.tenantPrisma.client;
  }

  async create(data: CreateCrmLeadInput, salesperson?: { id: string; name: string }) {
    return this.txService.run(async () => {
      const currency = await resolveActiveCurrency(this.prisma, data.currencyCode);
      const expectedRevenue = toDecimal(data.expectedRevenue ?? '0', 'درآمد مورد انتظار');
      assertCurrencyPrecision(
        expectedRevenue,
        currency.decimals,
        currency.code,
        'درآمد مورد انتظار',
      );

      const expectedWeightKg =
        data.expectedWeightKg !== undefined && data.expectedWeightKg !== null
          ? toDecimal(data.expectedWeightKg, 'وزن مورد انتظار')
          : null;

      const lead = await this.prisma.crmLead.create({
        data: {
          id: newId(),
          title: data.title,
          contactId: data.contactId ?? null,
          contactName: data.contactName,
          contactPhone: data.contactPhone ?? null,
          stage: data.stage ?? 'NEW',
          priority: data.priority ?? 1,
          currencyCode: currency.code,
          expectedRevenue,
          expectedWeightKg,
          probability: data.probability ?? 20,
          salespersonId: salesperson?.id ?? null,
          salespersonName: salesperson?.name ?? null,
          tags: JSON.stringify(data.tags ?? []),
          notes: data.notes ?? null,
          closeDate: data.closeDate ? new Date(data.closeDate) : null,
        },
        include: {
          contact: { select: { id: true, name: true } },
          currency: { select: { code: true, name: true, symbol: true, decimals: true } },
          saleOrder: {
            select: { id: true, quotationNo: true, orderNo: true, stage: true, currencyCode: true },
          },
        },
      });

      return this.formatLead(lead);
    });
  }

  async findAll(query: CrmLeadListQuery) {
    const where: Prisma.CrmLeadWhereInput = {
      deletedAt: null,
    };

    if (query.stage) {
      where.stage = query.stage;
    }

    if (query.contactId) {
      where.contactId = query.contactId;
    }

    if (query.salespersonId) {
      where.salespersonId = query.salespersonId;
    }

    if (query.currencyCode) {
      where.currencyCode = query.currencyCode;
    }

    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { title: { contains: s, mode: 'insensitive' } },
        { contactName: { contains: s, mode: 'insensitive' } },
        { contactPhone: { contains: s, mode: 'insensitive' } },
      ];
    }

    const items = await this.prisma.crmLead.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: query.limit ?? 50,
      include: {
        contact: { select: { id: true, name: true } },
        currency: { select: { code: true, name: true, symbol: true, decimals: true } },
        saleOrder: {
          select: { id: true, quotationNo: true, orderNo: true, stage: true, currencyCode: true },
        },
      },
    });

    return items.map((item) => this.formatLead(item));
  }

  async findById(id: string) {
    const lead = await this.prisma.crmLead.findFirst({
      where: { id, deletedAt: null },
      include: {
        contact: { select: { id: true, name: true } },
        currency: { select: { code: true, name: true, symbol: true, decimals: true } },
        saleOrder: {
          select: { id: true, quotationNo: true, orderNo: true, stage: true, currencyCode: true },
        },
      },
    });

    if (!lead) {
      throw new NotFoundException('فرصت فروش مورد نظر یافت نشد');
    }

    return this.formatLead(lead);
  }

  async update(id: string, data: UpdateCrmLeadInput) {
    return this.txService.run(async () => {
      const existing = await this.prisma.crmLead.findFirst({
        where: { id, deletedAt: null },
      });

      if (!existing) {
        throw new NotFoundException('فرصت فروش مورد نظر یافت نشد');
      }

      const targetCurrencyCode = data.currencyCode ?? existing.currencyCode;
      const currency = await resolveActiveCurrency(this.prisma, targetCurrencyCode);

      let expectedRevenueUpdate: Prisma.Decimal | undefined;
      if (data.expectedRevenue !== undefined) {
        expectedRevenueUpdate = toDecimal(data.expectedRevenue, 'درآمد مورد انتظار');
        assertCurrencyPrecision(
          expectedRevenueUpdate,
          currency.decimals,
          currency.code,
          'درآمد مورد انتظار',
        );
      }

      const updated = await this.prisma.crmLead.update({
        where: { id },
        data: {
          title: data.title !== undefined ? data.title : undefined,
          contactId: data.contactId !== undefined ? data.contactId : undefined,
          contactName: data.contactName !== undefined ? data.contactName : undefined,
          contactPhone: data.contactPhone !== undefined ? data.contactPhone : undefined,
          priority: data.priority !== undefined ? data.priority : undefined,
          ...(data.currencyCode !== undefined && { currencyCode: currency.code }),
          expectedRevenue: expectedRevenueUpdate,
          expectedWeightKg:
            data.expectedWeightKg !== undefined
              ? data.expectedWeightKg !== null
                ? toDecimal(data.expectedWeightKg, 'وزن مورد انتظار')
                : null
              : undefined,
          probability: data.probability !== undefined ? data.probability : undefined,
          tags: data.tags !== undefined ? JSON.stringify(data.tags) : undefined,
          notes: data.notes !== undefined ? data.notes : undefined,
          closeDate:
            data.closeDate !== undefined
              ? data.closeDate
                ? new Date(data.closeDate)
                : null
              : undefined,
        },
        include: {
          contact: { select: { id: true, name: true } },
          currency: { select: { code: true, name: true, symbol: true, decimals: true } },
          saleOrder: {
            select: { id: true, quotationNo: true, orderNo: true, stage: true, currencyCode: true },
          },
        },
      });

      return this.formatLead(updated);
    });
  }

  async transitionStage(id: string, data: TransitionCrmStageInput) {
    const existing = await this.prisma.crmLead.findFirst({
      where: { id, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException('فرصت فروش مورد نظر یافت نشد');
    }

    if (data.stage === 'LOST' && !data.lostReasonId && !data.lostNotes) {
      throw new BadRequestException('برای ثبت باخت فرصت، ثبت دلیل یا توضیحات باخت الزامی است');
    }

    const updated = await this.prisma.crmLead.update({
      where: { id },
      data: {
        stage: data.stage,
        lostReasonId: data.lostReasonId ?? existing.lostReasonId,
        lostNotes: data.lostNotes ?? existing.lostNotes,
        probability: data.stage === 'WON' ? 100 : data.stage === 'LOST' ? 0 : existing.probability,
      },
      include: {
        contact: { select: { id: true, name: true } },
        currency: { select: { code: true, name: true, symbol: true, decimals: true } },
        saleOrder: {
          select: { id: true, quotationNo: true, orderNo: true, stage: true, currencyCode: true },
        },
      },
    });

    return this.formatLead(updated);
  }

  async convertToQuotation(id: string, salesperson?: { id: string; name: string }) {
    return this.txService.run(async () => {
      const lead = await this.prisma.crmLead.findFirst({
        where: { id, deletedAt: null },
        include: {
          contact: true,
          currency: true,
        },
      });

      if (!lead) {
        throw new NotFoundException('فرصت فروش مورد نظر یافت نشد');
      }

      if (!lead.contactId) {
        throw new BadRequestException('برای صدور پیش‌فاکتور، اتصال فرصت به مشتری الزامی است');
      }

      const defaultUom =
        (await this.prisma.uom.findFirst({ where: { name: 'کیلوگرم', isActive: true } })) ??
        (await this.prisma.uom.findFirst({ where: { isActive: true } }));

      if (!defaultUom) {
        throw new BadRequestException('واحد اندازه‌گیری فعالی در سیستم یافت نشد');
      }

      const decimals = lead.currency?.decimals ?? 0;
      const qty =
        lead.expectedWeightKg && lead.expectedWeightKg.gt(0)
          ? lead.expectedWeightKg
          : new Prisma.Decimal(1);

      const unitPrice =
        lead.expectedRevenue.gt(0) && qty.gt(0)
          ? lead.expectedRevenue.div(qty).toDecimalPlaces(decimals, Prisma.Decimal.ROUND_HALF_UP)
          : new Prisma.Decimal(0);

      // Create quotation via SalesService public facade using exact Decimal strings
      const quotation = await this.salesService.create(
        {
          customerId: lead.contactId,
          customerName: lead.contactName,
          currencyCode: lead.currencyCode,
          notes: `صادرشده از فرصت CRM: ${lead.title}`,
          lines: [
            {
              productName: lead.title,
              mill: '',
              uomId: defaultUom.id,
              quantity: qty.toString(),
              unitPrice: unitPrice.toFixed(decimals),
              taxPercent: 10,
              weightKg:
                lead.expectedWeightKg && lead.expectedWeightKg.gt(0)
                  ? lead.expectedWeightKg.toString()
                  : null,
            },
          ],
        },
        salesperson,
      );

      const updatedLead = await this.prisma.crmLead.update({
        where: { id },
        data: {
          saleOrderId: quotation.id,
          stage: 'QUOTED',
          probability: Math.max(lead.probability, 60),
        },
        include: {
          contact: { select: { id: true, name: true } },
          currency: { select: { code: true, name: true, symbol: true, decimals: true } },
          saleOrder: {
            select: { id: true, quotationNo: true, orderNo: true, stage: true, currencyCode: true },
          },
        },
      });

      return {
        lead: this.formatLead(updatedLead),
        quotation,
      };
    });
  }

  async getPipelineMetrics() {
    const leads = await this.prisma.crmLead.findMany({
      where: { deletedAt: null },
      include: {
        currency: { select: { code: true, name: true, symbol: true, decimals: true } },
      },
    });

    // Aggregate revenue strictly per currency (never sum across different currencies)
    const byCurrency = new Map<
      string,
      {
        currencyCode: string;
        currencyName: string;
        currencySymbol: string;
        decimals: number;
        leadCount: number;
        totalRevenue: Prisma.Decimal;
      }
    >();

    let totalWeightKg = new Prisma.Decimal(0);
    let hasWeight = false;

    const countsByStage: Record<string, number> = {
      NEW: 0,
      CONTACTED: 0,
      NEEDS_ANALYSIS: 0,
      QUOTED: 0,
      NEGOTIATION: 0,
      WON: 0,
      LOST: 0,
    };

    for (const l of leads) {
      const code = l.currencyCode;
      const existing = byCurrency.get(code) ?? {
        currencyCode: code,
        currencyName: l.currency?.name ?? code,
        currencySymbol: l.currency?.symbol ?? code,
        decimals: l.currency?.decimals ?? 0,
        leadCount: 0,
        totalRevenue: new Prisma.Decimal(0),
      };
      existing.leadCount += 1;
      existing.totalRevenue = existing.totalRevenue.plus(l.expectedRevenue);
      byCurrency.set(code, existing);

      if (l.expectedWeightKg !== null) {
        hasWeight = true;
        totalWeightKg = totalWeightKg.plus(l.expectedWeightKg);
      }

      const currentStageCount = countsByStage[l.stage];
      if (currentStageCount !== undefined) {
        countsByStage[l.stage] = currentStageCount + 1;
      }
    }

    const totalClosed = (countsByStage['WON'] ?? 0) + (countsByStage['LOST'] ?? 0);
    const winRatePercent =
      totalClosed > 0 ? Math.round(((countsByStage['WON'] ?? 0) / totalClosed) * 100) : 0;

    return {
      totalsByCurrency: Array.from(byCurrency.values()).map((c) => ({
        currencyCode: c.currencyCode,
        currencyName: c.currencyName,
        currencySymbol: c.currencySymbol,
        leadCount: c.leadCount,
        totalRevenue: formatMoney(c.totalRevenue, c.decimals),
      })),
      totalWeightKg: hasWeight ? totalWeightKg.toString() : null,
      totalLeads: leads.length,
      countsByStage,
      winRatePercent,
    };
  }

  private formatLead(lead: CrmLeadWithRelations) {
    let tagsArray: string[] = [];
    if (typeof lead.tags === 'string') {
      try {
        tagsArray = JSON.parse(lead.tags) as string[];
      } catch {
        tagsArray = [];
      }
    } else if (Array.isArray(lead.tags)) {
      tagsArray = lead.tags as string[];
    }

    const decimals = lead.currency?.decimals ?? 0;

    return {
      id: lead.id,
      title: lead.title,
      contactId: lead.contactId,
      contactName: lead.contactName,
      contactPhone: lead.contactPhone,
      stage: lead.stage,
      priority: lead.priority,
      currencyCode: lead.currencyCode,
      currencySymbol: lead.currency?.symbol,
      expectedRevenue: formatMoney(lead.expectedRevenue, decimals),
      expectedWeightKg: formatDecimalTrimmed(lead.expectedWeightKg),
      probability: lead.probability,
      salespersonId: lead.salespersonId,
      salespersonName: lead.salespersonName,
      lostReasonId: lead.lostReasonId,
      lostNotes: lead.lostNotes,
      saleOrderId: lead.saleOrderId,
      tags: tagsArray,
      notes: lead.notes,
      closeDate: lead.closeDate
        ? lead.closeDate instanceof Date
          ? lead.closeDate.toISOString()
          : lead.closeDate
        : null,
      contact: lead.contact,
      saleOrder: lead.saleOrder,
      createdAt: lead.createdAt instanceof Date ? lead.createdAt.toISOString() : lead.createdAt,
      updatedAt: lead.updatedAt instanceof Date ? lead.updatedAt.toISOString() : lead.updatedAt,
      deletedAt: lead.deletedAt
        ? lead.deletedAt instanceof Date
          ? lead.deletedAt.toISOString()
          : lead.deletedAt
        : null,
    };
  }
}
