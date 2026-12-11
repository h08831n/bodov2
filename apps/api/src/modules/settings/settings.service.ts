import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import fs from 'node:fs';
import { newId } from '@bodo/utils';
import { TenantPrismaService, getCurrentDb } from '../../infra/tenancy';
import { filestorePath } from '../../infra/filestore';
import {
  CompanySettings,
  UpdateCompanySettingsInput,
  OfficialInvoiceView,
  OfficialInvoiceParty,
  OfficialInvoiceLine,
} from '@bodo/contracts';
import {
  formatDecimalTrimmed,
  formatMoney,
  moneyToPersianWords,
  resolveActiveCurrency,
} from '../../common/money';
import {
  generateShareToken,
  hashShareToken,
  isPlausibleShareToken,
} from '../../common/security/share-token.util';

const ALLOWED_LOGO_EXTS: Array<{ ext: string; mime: string }> = [
  { ext: 'png', mime: 'image/png' },
  { ext: 'jpg', mime: 'image/jpeg' },
  { ext: 'webp', mime: 'image/webp' },
];

function detectImageType(buffer: Buffer): { ext: string; mime: string } | null {
  if (buffer.length < 12) return null;
  // PNG: 89 50 4E 47
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { ext: 'png', mime: 'image/png' };
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

@Injectable()
export class SettingsService {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  private get prisma() {
    return this.tenantPrisma.client;
  }

  async getSettings(): Promise<CompanySettings> {
    let profile = await this.prisma.companyProfile.findUnique({
      where: { id: 1 },
    });

    if (!profile) {
      profile = await this.prisma.companyProfile.create({
        data: {
          id: 1,
          name: '',
          defaultTaxRate: new Prisma.Decimal(10),
          defaultQuoteValidityDays: 1,
          defaultCurrencyCode: 'IRT',
        },
      });
    }

    return this.formatProfile(profile);
  }

  async updateSettings(data: UpdateCompanySettingsInput): Promise<CompanySettings> {
    let currencyCode: string | undefined;
    if (data.defaultCurrencyCode !== undefined) {
      const currency = await resolveActiveCurrency(this.prisma, data.defaultCurrencyCode);
      currencyCode = currency.code;
    }

    const updateData: Prisma.CompanyProfileUpdateInput = {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.legalName !== undefined && { legalName: data.legalName }),
      ...(data.nationalId !== undefined && { nationalId: data.nationalId }),
      ...(data.registrationNo !== undefined && { registrationNo: data.registrationNo }),
      ...(data.economicCode !== undefined && { economicCode: data.economicCode }),
      ...(data.phone !== undefined && { phone: data.phone }),
      ...(data.email !== undefined && { email: data.email }),
      ...(data.website !== undefined && { website: data.website }),
      ...(data.address !== undefined && { address: data.address }),
      ...(data.postalCode !== undefined && { postalCode: data.postalCode }),
      ...(data.bankName !== undefined && { bankName: data.bankName }),
      ...(data.accountNumber !== undefined && { accountNumber: data.accountNumber }),
      ...(data.iban !== undefined && { iban: data.iban }),
      ...(data.defaultTaxRate !== undefined && {
        defaultTaxRate: new Prisma.Decimal(data.defaultTaxRate),
      }),
      ...(data.defaultQuoteValidityDays !== undefined && {
        defaultQuoteValidityDays: data.defaultQuoteValidityDays,
      }),
      ...(data.termsAndConditions !== undefined && {
        termsAndConditions: data.termsAndConditions,
      }),
      ...(currencyCode !== undefined && { defaultCurrencyCode: currencyCode }),
    };

    const updated = await this.prisma.companyProfile.upsert({
      where: { id: 1 },
      create: {
        id: 1,
        name: data.name || '',
        legalName: data.legalName,
        nationalId: data.nationalId,
        economicCode: data.economicCode,
        registrationNo: data.registrationNo,
        phone: data.phone,
        email: data.email,
        website: data.website,
        address: data.address,
        postalCode: data.postalCode,
        bankName: data.bankName,
        accountNumber: data.accountNumber,
        iban: data.iban,
        defaultTaxRate: new Prisma.Decimal(data.defaultTaxRate ?? 10),
        defaultQuoteValidityDays: data.defaultQuoteValidityDays ?? 1,
        termsAndConditions: data.termsAndConditions,
        defaultCurrencyCode: currencyCode ?? 'IRT',
      },
      update: updateData,
    });

    return this.formatProfile(updated);
  }

  async uploadCompanyLogo(
    file: { buffer?: Buffer; mimetype?: string; originalname?: string } | undefined,
  ): Promise<CompanySettings> {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('فایل لوگو ارسال نشده است');
    }

    const detected = detectImageType(file.buffer);
    if (!detected) {
      throw new BadRequestException('تنها تصاویر با فرمت PNG، JPEG یا WEBP مجاز هستند');
    }

    const db = getCurrentDb();
    const existing = await this.prisma.companyProfile.findUnique({
      where: { id: 1 },
      select: { logoFileId: true },
    });

    const logoFileId = newId();
    const targetDir = filestorePath(db, 'company');
    fs.mkdirSync(targetDir, { recursive: true });

    const targetFile = filestorePath(db, 'company', `${logoFileId}.${detected.ext}`);
    fs.writeFileSync(targetFile, file.buffer);

    if (existing?.logoFileId) {
      for (const candidate of ALLOWED_LOGO_EXTS) {
        const oldPath = filestorePath(db, 'company', `${existing.logoFileId}.${candidate.ext}`);
        if (fs.existsSync(oldPath)) {
          fs.rmSync(oldPath, { force: true });
        }
      }
    }

    const updated = await this.prisma.companyProfile.upsert({
      where: { id: 1 },
      create: {
        id: 1,
        name: '',
        logoFileId,
        defaultCurrencyCode: 'IRT',
      },
      update: { logoFileId },
    });

    return this.formatProfile(updated);
  }

  async getCompanyLogoFile(): Promise<{ buffer: Buffer; mimeType: string }> {
    const db = getCurrentDb();
    const profile = await this.prisma.companyProfile.findUnique({
      where: { id: 1 },
      select: { logoFileId: true },
    });

    if (!profile?.logoFileId) {
      throw new NotFoundException('لوگوی شرکت ثبت نشده است');
    }

    for (const candidate of ALLOWED_LOGO_EXTS) {
      const candidatePath = filestorePath(db, 'company', `${profile.logoFileId}.${candidate.ext}`);
      if (fs.existsSync(candidatePath)) {
        return {
          buffer: fs.readFileSync(candidatePath),
          mimeType: candidate.mime,
        };
      }
    }

    throw new NotFoundException('فایل لوگوی شرکت یافت نشد');
  }

  async getOfficialInvoiceData(saleOrderId: string): Promise<OfficialInvoiceView> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      saleOrderId,
    );

    const order = await this.prisma.saleOrder.findFirst({
      where: {
        deletedAt: null,
        OR: [
          ...(isUuid ? [{ id: saleOrderId }] : []),
          { quotationNo: saleOrderId },
          { orderNo: saleOrderId },
        ],
      },
      include: {
        lines: {
          orderBy: { createdAt: 'asc' },
          include: { uom: { select: { name: true } } },
        },
        customer: true,
        currency: true,
        weighbridgeSlips: { where: { deletedAt: null }, select: { netWeightKg: true } },
      },
    });

    if (!order) {
      throw new NotFoundException('سفارش مورد نظر جهت صدور فاکتور رسمی یافت نشد');
    }

    return this.buildOfficialInvoiceView(order, { includeProductCodes: true });
  }

  async createInvoiceShareLink(saleOrderId: string, expiresInHours = 72, createdById?: string) {
    const order = await this.prisma.saleOrder.findFirst({
      where: { id: saleOrderId, deletedAt: null },
      select: { id: true },
    });
    if (!order) {
      throw new NotFoundException('سفارش مورد نظر یافت نشد');
    }

    const { token, tokenHash } = generateShareToken();
    const expiresAt = new Date(Date.now() + expiresInHours * 3600 * 1000);

    const link = await this.prisma.invoiceShareLink.create({
      data: {
        id: newId(),
        saleOrderId: order.id,
        tokenHash,
        expiresAt,
        createdById: createdById ?? null,
      },
    });

    return {
      id: link.id,
      token,
      expiresAt: link.expiresAt.toISOString(),
      createdAt: link.createdAt.toISOString(),
    };
  }

  async listInvoiceShareLinks(saleOrderId: string) {
    const links = await this.prisma.invoiceShareLink.findMany({
      where: { saleOrderId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        expiresAt: true,
        revokedAt: true,
        createdAt: true,
      },
    });

    return links.map((l) => ({
      id: l.id,
      expiresAt: l.expiresAt.toISOString(),
      revokedAt: l.revokedAt ? l.revokedAt.toISOString() : null,
      createdAt: l.createdAt.toISOString(),
    }));
  }

  async revokeInvoiceShareLink(shareId: string) {
    const link = await this.prisma.invoiceShareLink.findUnique({
      where: { id: shareId },
      select: { id: true, revokedAt: true },
    });
    if (!link) {
      throw new NotFoundException('لینک اشتراک مورد نظر یافت نشد');
    }

    await this.prisma.invoiceShareLink.update({
      where: { id: shareId },
      data: { revokedAt: link.revokedAt ?? new Date() },
    });

    return { success: true };
  }

  /**
   * Public customer endpoint: resolves shared invoice ONLY via SHA-256 hash of a >=32B random token.
   * Returns uniform 404 for malformed, unknown, revoked, or expired tokens, or deleted orders.
   */
  async getSharedOfficialInvoice(rawToken: string): Promise<OfficialInvoiceView> {
    if (!isPlausibleShareToken(rawToken)) {
      throw new NotFoundException('فاکتور مورد نظر یافت نشد');
    }

    const tokenHash = hashShareToken(rawToken);
    const now = new Date();

    const shareLink = await this.prisma.invoiceShareLink.findFirst({
      where: {
        tokenHash,
        revokedAt: null,
        expiresAt: { gt: now },
        saleOrder: {
          deletedAt: null,
        },
      },
      include: {
        saleOrder: {
          include: {
            lines: {
              orderBy: { createdAt: 'asc' },
              include: { uom: { select: { name: true } } },
            },
            customer: true,
            currency: true,
            weighbridgeSlips: { where: { deletedAt: null }, select: { netWeightKg: true } },
          },
        },
      },
    });

    if (!shareLink) {
      throw new NotFoundException('فاکتور مورد نظر یافت نشد');
    }

    return this.buildOfficialInvoiceView(shareLink.saleOrder, { includeProductCodes: false });
  }

  private async buildOfficialInvoiceView(
    order: {
      quotationNo: string;
      orderNo: string | null;
      customerName: string;
      date: Date;
      expiryDate: Date | null;
      currencyCode: string;
      subtotal: Prisma.Decimal;
      taxAmount: Prisma.Decimal;
      freightAmount: Prisma.Decimal;
      grandTotal: Prisma.Decimal;
      totalWeightKg: Prisma.Decimal | null;
      shippingAddress: string | null;
      notes: string | null;
      customer?: {
        nationalId: string | null;
        economicCode: string | null;
        phone: string | null;
        address: string | null;
        city: string | null;
      } | null;
      currency?: {
        code: string;
        name: string;
        symbol: string;
        decimals: number;
      } | null;
      lines: Array<{
        productId: string | null;
        productName: string;
        mill: string;
        quantity: Prisma.Decimal;
        unitPrice: Prisma.Decimal;
        taxPercent: Prisma.Decimal;
        totalPrice: Prisma.Decimal;
        uom?: { name: string } | null;
      }>;
      weighbridgeSlips?: Array<{ netWeightKg: Prisma.Decimal }>;
    },
    options: { includeProductCodes: boolean },
  ): Promise<OfficialInvoiceView> {
    const companySettings = await this.getSettings();
    const decimals = order.currency?.decimals ?? 0;
    const currencyName = order.currency?.name ?? order.currencyCode;
    const currencySymbol = order.currency?.symbol ?? order.currencyCode;

    const seller: OfficialInvoiceParty = {
      name: companySettings.name,
      legalName: companySettings.legalName || companySettings.name,
      economicCode: companySettings.economicCode || '',
      nationalId: companySettings.nationalId || '',
      registrationNo: companySettings.registrationNo || '',
      postalCode: companySettings.postalCode || '',
      phone: companySettings.phone || '',
      address: companySettings.address || '',
      bankName: companySettings.bankName || '',
      accountNumber: companySettings.accountNumber || '',
      iban: companySettings.iban || '',
    };

    const customer = order.customer;
    const buyer: OfficialInvoiceParty = {
      name: order.customerName,
      legalName: order.customerName,
      economicCode: customer?.economicCode || customer?.nationalId || '—',
      nationalId: customer?.nationalId || '—',
      registrationNo: '—',
      postalCode: '—',
      phone: customer?.phone || '—',
      address: order.shippingAddress || customer?.address || customer?.city || '—',
    };

    let totalQuantity = new Prisma.Decimal(0);
    let subtotal = new Prisma.Decimal(0);
    let taxAmount = new Prisma.Decimal(0);

    const lines: OfficialInvoiceLine[] = order.lines.map((line, idx) => {
      const lineSubtotal = line.quantity
        .mul(line.unitPrice)
        .toDecimalPlaces(decimals, Prisma.Decimal.ROUND_HALF_UP);
      const lineTax = lineSubtotal
        .mul(line.taxPercent)
        .div(100)
        .toDecimalPlaces(decimals, Prisma.Decimal.ROUND_HALF_UP);
      const lineTotal = lineSubtotal.plus(lineTax);

      totalQuantity = totalQuantity.plus(line.quantity);
      subtotal = subtotal.plus(lineSubtotal);
      taxAmount = taxAmount.plus(lineTax);

      return {
        rowNo: idx + 1,
        ...(options.includeProductCodes && {
          code: line.productId ? line.productId.slice(0, 8).toUpperCase() : `STL-${idx + 1}`,
        }),
        description: line.productName,
        mill: line.mill,
        unit: line.uom?.name ?? '',
        quantity: line.quantity.toString(),
        unitPrice: formatMoney(line.unitPrice, decimals),
        subtotal: formatMoney(lineSubtotal, decimals),
        discount: formatMoney(0, decimals),
        subtotalAfterDiscount: formatMoney(lineSubtotal, decimals),
        taxPercent: line.taxPercent.toString(),
        taxAmount: formatMoney(lineTax, decimals),
        totalPrice: formatMoney(lineTotal, decimals),
      };
    });

    const freightAmount = order.freightAmount ?? new Prisma.Decimal(0);
    const grandTotal = subtotal.plus(taxAmount).plus(freightAmount);

    let effectiveWeightKg: Prisma.Decimal | null = order.totalWeightKg;
    if (order.weighbridgeSlips && order.weighbridgeSlips.length > 0) {
      let wbSum = new Prisma.Decimal(0);
      for (const slip of order.weighbridgeSlips) {
        wbSum = wbSum.plus(slip.netWeightKg);
      }
      if (wbSum.gt(0)) {
        effectiveWeightKg = wbSum;
      }
    }

    const grandTotalWords = moneyToPersianWords(grandTotal, currencyName);

    return {
      invoiceNumber: order.orderNo || order.quotationNo,
      quotationNo: order.quotationNo,
      currencyCode: order.currencyCode,
      currencyName,
      currencySymbol,
      date:
        order.date instanceof Date
          ? order.date.toISOString().slice(0, 10)
          : String(order.date).slice(0, 10),
      expiryDate: order.expiryDate
        ? order.expiryDate instanceof Date
          ? order.expiryDate.toISOString().slice(0, 10)
          : String(order.expiryDate).slice(0, 10)
        : null,
      seller,
      buyer,
      lines,
      totals: {
        currencyCode: order.currencyCode,
        currencyName,
        currencySymbol,
        totalQuantity: totalQuantity.toString(),
        totalWeightKg: formatDecimalTrimmed(effectiveWeightKg),
        subtotal: formatMoney(subtotal, decimals),
        discount: formatMoney(0, decimals),
        subtotalAfterDiscount: formatMoney(subtotal, decimals),
        taxAmount: formatMoney(taxAmount, decimals),
        freightAmount: formatMoney(freightAmount, decimals),
        grandTotal: formatMoney(grandTotal, decimals),
        grandTotalWords,
      },
      shippingAddress: order.shippingAddress,
      termsAndConditions: companySettings.termsAndConditions,
      notes: order.notes,
    };
  }

  private formatProfile(profile: {
    id: number;
    name: string;
    legalName: string | null;
    nationalId: string | null;
    registrationNo: string | null;
    economicCode: string | null;
    phone: string | null;
    email: string | null;
    website: string | null;
    address: string | null;
    postalCode: string | null;
    bankName: string | null;
    accountNumber: string | null;
    iban: string | null;
    defaultCurrencyCode: string;
    defaultTaxRate: Prisma.Decimal;
    defaultQuoteValidityDays: number;
    termsAndConditions: string | null;
    logoFileId: string | null;
    updatedAt: Date;
  }): CompanySettings {
    return {
      id: profile.id,
      name: profile.name,
      legalName: profile.legalName,
      nationalId: profile.nationalId,
      registrationNo: profile.registrationNo,
      economicCode: profile.economicCode,
      phone: profile.phone,
      email: profile.email,
      website: profile.website,
      address: profile.address,
      postalCode: profile.postalCode,
      bankName: profile.bankName,
      accountNumber: profile.accountNumber,
      iban: profile.iban,
      defaultCurrencyCode: profile.defaultCurrencyCode,
      defaultTaxRate: Number(profile.defaultTaxRate),
      defaultQuoteValidityDays: profile.defaultQuoteValidityDays,
      termsAndConditions: profile.termsAndConditions,
      logoFileId: profile.logoFileId,
      updatedAt: profile.updatedAt.toISOString(),
    };
  }
}
