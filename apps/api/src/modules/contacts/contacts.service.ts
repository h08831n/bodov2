import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ContactType } from '@prisma/client';
import { newId } from '@bodo/utils';
import { TenantPrismaService } from '../../infra/tenancy';
import { CreateContactInput, UpdateContactInput, ContactListQuery } from '@bodo/contracts';
import {
  assertCurrencyPrecision,
  formatMoney,
  resolveActiveCurrency,
  toDecimal,
} from '../../common/money';

@Injectable()
export class ContactsService {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  private get prisma() {
    return this.tenantPrisma.client;
  }

  async create(data: CreateContactInput) {
    const currency = await resolveActiveCurrency(this.prisma, data.currencyCode);
    const creditLimit = toDecimal(data.creditLimit ?? '0', 'سقف اعتبار');
    assertCurrencyPrecision(creditLimit, currency.decimals, currency.code, 'سقف اعتبار');

    const contact = await this.prisma.contact.create({
      data: {
        id: newId(),
        type: data.type ?? 'CUSTOMER',
        name: data.name,
        companyName: data.companyName ?? null,
        nationalId: data.nationalId ?? null,
        economicCode: data.economicCode ?? null,
        phone: data.phone ?? null,
        mobile: data.mobile ?? null,
        email: data.email ?? null,
        city: data.city ?? null,
        address: data.address ?? null,
        currencyCode: currency.code,
        creditLimit,
        balance: new Prisma.Decimal(0),
      },
      include: { currency: true },
    });

    return this.formatContact(contact);
  }

  async findAll(query: ContactListQuery) {
    const where: Prisma.ContactWhereInput = {
      deletedAt: null,
    };

    if (query.type) {
      where.type = query.type;
    }

    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { name: { contains: s, mode: 'insensitive' } },
        { companyName: { contains: s, mode: 'insensitive' } },
        { mobile: { contains: s } },
        { phone: { contains: s } },
      ];
    }

    const items = await this.prisma.contact.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: query.limit ?? 50,
      include: { currency: true },
    });

    return items.map((item) => this.formatContact(item));
  }

  async findById(id: string) {
    const contact = await this.prisma.contact.findFirst({
      where: { id, deletedAt: null },
      include: { currency: true },
    });

    if (!contact) {
      throw new NotFoundException('مخاطب مورد نظر یافت نشد');
    }

    return this.formatContact(contact);
  }

  async update(id: string, data: UpdateContactInput) {
    const existing = await this.findById(id);
    const targetCurrencyCode = data.currencyCode ?? existing.currencyCode;
    const currency = await resolveActiveCurrency(this.prisma, targetCurrencyCode);

    let creditLimitUpdate: Prisma.Decimal | undefined;
    if (data.creditLimit !== undefined) {
      creditLimitUpdate = toDecimal(data.creditLimit, 'سقف اعتبار');
      assertCurrencyPrecision(creditLimitUpdate, currency.decimals, currency.code, 'سقف اعتبار');
    }

    const updated = await this.prisma.contact.update({
      where: { id },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.type !== undefined && { type: data.type }),
        ...(data.companyName !== undefined && { companyName: data.companyName }),
        ...(data.nationalId !== undefined && { nationalId: data.nationalId }),
        ...(data.economicCode !== undefined && { economicCode: data.economicCode }),
        ...(data.phone !== undefined && { phone: data.phone }),
        ...(data.mobile !== undefined && { mobile: data.mobile }),
        ...(data.email !== undefined && { email: data.email }),
        ...(data.city !== undefined && { city: data.city }),
        ...(data.address !== undefined && { address: data.address }),
        ...(data.currencyCode !== undefined && { currencyCode: currency.code }),
        ...(creditLimitUpdate !== undefined && { creditLimit: creditLimitUpdate }),
      },
      include: { currency: true },
    });

    return this.formatContact(updated);
  }

  async delete(id: string) {
    await this.findById(id);

    await this.prisma.contact.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return { success: true };
  }

  private formatContact(c: {
    id: string;
    type: ContactType;
    name: string;
    companyName: string | null;
    nationalId: string | null;
    economicCode: string | null;
    phone: string | null;
    mobile: string | null;
    email: string | null;
    city: string | null;
    address: string | null;
    currencyCode: string;
    balance: Prisma.Decimal;
    creditLimit: Prisma.Decimal;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
    deletedAt: Date | null;
    currency?: { decimals: number } | null;
  }) {
    const decimals = c.currency?.decimals ?? 0;
    return {
      id: c.id,
      type: c.type,
      name: c.name,
      companyName: c.companyName,
      nationalId: c.nationalId,
      economicCode: c.economicCode,
      phone: c.phone,
      mobile: c.mobile,
      email: c.email,
      city: c.city,
      address: c.address,
      currencyCode: c.currencyCode,
      balance: formatMoney(c.balance, decimals),
      creditLimit: formatMoney(c.creditLimit, decimals),
      isActive: c.isActive,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
      deletedAt: c.deletedAt ? c.deletedAt.toISOString() : null,
    };
  }
}
