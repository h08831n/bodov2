import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import {
  Prisma,
  ProductCategoryType,
  ProductType,
  InvoicingPolicy,
  ProductTemplate,
  ProductCategory,
  Uom,
  Product,
  SupplierInfo,
} from '@prisma/client';
import { newId } from '@bodo/utils';
import { TenantPrismaService, TenantTransactionService } from '../../infra/tenancy';
import {
  CreateProductInput,
  UpdateProductInput,
  ProductListQuery,
  CreateProductTemplateInput,
  UpdateProductTemplateInput,
  CreateProductCategoryInput,
  CreateProductAttributeInput,
  CreateSupplierInfoInput,
} from '@bodo/contracts';
import {
  assertCurrencyPrecision,
  formatDecimalTrimmed,
  formatMoney,
  resolveActiveCurrency,
  toDecimal,
} from '../../common/money';

type UomWithCategory = Uom & { category?: { id: string; name: string } | null };

type ProductWithRelations = Product & {
  defaultSalesUom?: UomWithCategory | null;
  salesUoms?: Array<{ uom: UomWithCategory }>;
  currency?: { code: string; decimals: number } | null;
  template?: ProductTemplate | null;
  supplierInfos?: Array<SupplierInfo & { currency?: { decimals: number } | null }>;
};

@Injectable()
export class ProductsService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly txService: TenantTransactionService,
  ) {}

  private get prisma() {
    return this.tenantPrisma.client;
  }

  private async validateSalesUoms(defaultSalesUomId: string, allowedSalesUomIds?: string[]) {
    const mergedIds = Array.from(new Set([defaultSalesUomId, ...(allowedSalesUomIds ?? [])]));
    const uoms = await this.prisma.uom.findMany({
      where: { id: { in: mergedIds }, isActive: true },
    });

    if (uoms.length !== mergedIds.length) {
      throw new BadRequestException('یک یا چند واحد اندازه‌گیری انتخاب‌شده معتبر یا فعال نیستند');
    }

    return mergedIds;
  }

  private readonly productInclude = {
    defaultSalesUom: { include: { category: true } },
    salesUoms: { include: { uom: { include: { category: true } } } },
    currency: { select: { code: true, decimals: true } },
  } as const;

  // ───────────── Product Templates ─────────────

  async createTemplate(data: CreateProductTemplateInput) {
    const currency = await resolveActiveCurrency(this.prisma, data.currencyCode);
    const salesPrice = toDecimal(data.salesPrice ?? '0', 'قیمت فروش');
    const costPrice = toDecimal(data.costPrice ?? '0', 'قیمت تمام‌شده');
    assertCurrencyPrecision(salesPrice, currency.decimals, currency.code, 'قیمت فروش');
    assertCurrencyPrecision(costPrice, currency.decimals, currency.code, 'قیمت تمام‌شده');

    const template = await this.prisma.productTemplate.create({
      data: {
        id: newId(),
        name: data.name,
        type: (data.type as ProductType) ?? ProductType.STORABLE,
        invoicingPolicy: (data.invoicingPolicy as InvoicingPolicy) ?? InvoicingPolicy.ORDERED,
        categoryId: data.categoryId ?? null,
        defaultCode: data.defaultCode ?? null,
        barcode: data.barcode ?? null,
        currencyCode: currency.code,
        salesPrice,
        costPrice,
        uomId: data.uomId ?? null,
        purchaseUomId: data.purchaseUomId ?? null,
        canBeSold: data.canBeSold ?? true,
        canBePurchased: data.canBePurchased ?? true,
        descriptionSale: data.descriptionSale ?? null,
        descriptionPurchase: data.descriptionPurchase ?? null,
        internalNotes: data.internalNotes ?? null,
        weightKg: data.weightKg ? toDecimal(data.weightKg, 'وزن') : null,
      },
      include: {
        category: true,
        uom: true,
        purchaseUom: true,
        currency: { select: { code: true, decimals: true } },
        variants: { include: this.productInclude },
      },
    });

    return this.formatTemplate(template);
  }

  async findAllTemplates(query?: { search?: string; categoryId?: string }) {
    const where: Prisma.ProductTemplateWhereInput = {
      deletedAt: null,
    };

    if (query?.categoryId) {
      where.categoryId = query.categoryId;
    }

    if (query?.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { name: { contains: s, mode: 'insensitive' } },
        { defaultCode: { contains: s, mode: 'insensitive' } },
      ];
    }

    const items = await this.prisma.productTemplate.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        category: true,
        uom: true,
        purchaseUom: true,
        currency: { select: { code: true, decimals: true } },
        variants: { where: { deletedAt: null }, include: this.productInclude },
      },
    });

    return items.map((t) => this.formatTemplate(t));
  }

  async findTemplateById(id: string) {
    const template = await this.prisma.productTemplate.findFirst({
      where: { id, deletedAt: null },
      include: {
        category: true,
        uom: true,
        purchaseUom: true,
        currency: { select: { code: true, decimals: true } },
        variants: {
          where: { deletedAt: null },
          include: {
            ...this.productInclude,
            attributeValues: {
              include: {
                attributeValue: {
                  include: { attribute: true },
                },
              },
            },
          },
        },
        supplierInfos: {
          include: {
            vendor: true,
            currency: { select: { code: true, decimals: true } },
          },
        },
      },
    });

    if (!template) {
      throw new NotFoundException('الگوی کالای مورد نظر یافت نشد');
    }

    return this.formatTemplate(template);
  }

  async updateTemplate(id: string, data: UpdateProductTemplateInput) {
    const existing = await this.findTemplateById(id);
    const currency = await resolveActiveCurrency(
      this.prisma,
      data.currencyCode ?? existing.currencyCode,
    );

    let salesPriceUpdate: Prisma.Decimal | undefined;
    if (data.salesPrice !== undefined) {
      salesPriceUpdate = toDecimal(data.salesPrice, 'قیمت فروش');
      assertCurrencyPrecision(salesPriceUpdate, currency.decimals, currency.code, 'قیمت فروش');
    }

    let costPriceUpdate: Prisma.Decimal | undefined;
    if (data.costPrice !== undefined) {
      costPriceUpdate = toDecimal(data.costPrice, 'قیمت تمام‌شده');
      assertCurrencyPrecision(costPriceUpdate, currency.decimals, currency.code, 'قیمت تمام‌شده');
    }

    const updated = await this.prisma.productTemplate.update({
      where: { id },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.type !== undefined && { type: data.type as ProductType }),
        ...(data.invoicingPolicy !== undefined && {
          invoicingPolicy: data.invoicingPolicy as InvoicingPolicy,
        }),
        ...(data.categoryId !== undefined && { categoryId: data.categoryId }),
        ...(data.defaultCode !== undefined && { defaultCode: data.defaultCode }),
        ...(data.barcode !== undefined && { barcode: data.barcode }),
        ...(data.currencyCode !== undefined && { currencyCode: currency.code }),
        ...(salesPriceUpdate !== undefined && { salesPrice: salesPriceUpdate }),
        ...(costPriceUpdate !== undefined && { costPrice: costPriceUpdate }),
        ...(data.uomId !== undefined && { uomId: data.uomId }),
        ...(data.purchaseUomId !== undefined && { purchaseUomId: data.purchaseUomId }),
        ...(data.canBeSold !== undefined && { canBeSold: data.canBeSold }),
        ...(data.canBePurchased !== undefined && { canBePurchased: data.canBePurchased }),
        ...(data.descriptionSale !== undefined && { descriptionSale: data.descriptionSale }),
        ...(data.descriptionPurchase !== undefined && {
          descriptionPurchase: data.descriptionPurchase,
        }),
        ...(data.internalNotes !== undefined && { internalNotes: data.internalNotes }),
        ...(data.weightKg !== undefined && {
          weightKg: data.weightKg ? toDecimal(data.weightKg, 'وزن') : null,
        }),
      },
      include: {
        category: true,
        uom: true,
        purchaseUom: true,
        currency: { select: { code: true, decimals: true } },
        variants: { where: { deletedAt: null }, include: this.productInclude },
      },
    });

    return this.formatTemplate(updated);
  }

  async deleteTemplate(id: string) {
    await this.findTemplateById(id);

    await this.prisma.productTemplate.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return { success: true };
  }

  // ───────────── Categories ─────────────

  async findAllCategories() {
    return this.prisma.productCategory.findMany({
      orderBy: { name: 'asc' },
      include: {
        parent: true,
        children: true,
      },
    });
  }

  async createCategory(data: CreateProductCategoryInput) {
    let fullPath = data.name;
    if (data.parentId) {
      const parent = await this.prisma.productCategory.findUnique({
        where: { id: data.parentId },
      });
      if (parent) {
        fullPath = `${parent.fullPath || parent.name} / ${data.name}`;
      }
    }

    return this.prisma.productCategory.create({
      data: {
        id: newId(),
        name: data.name,
        parentId: data.parentId ?? null,
        fullPath,
      },
    });
  }

  // ───────────── Attributes & Values ─────────────

  async findAllAttributes() {
    return this.prisma.productAttribute.findMany({
      orderBy: { sequence: 'asc' },
      include: {
        values: {
          orderBy: { sequence: 'asc' },
        },
      },
    });
  }

  async createAttribute(data: CreateProductAttributeInput) {
    return this.prisma.productAttribute.create({
      data: {
        id: newId(),
        name: data.name,
        displayType: data.displayType ?? 'radio',
        sequence: data.sequence ?? 0,
        ...(data.values && {
          values: {
            create: data.values.map((val, idx) => ({
              id: newId(),
              name: val,
              sequence: idx,
            })),
          },
        }),
      },
      include: { values: true },
    });
  }

  // ───────────── Units of Measure (UoM) ─────────────

  async findAllUoms() {
    const uoms = await this.prisma.uom.findMany({
      where: { isActive: true },
      orderBy: [{ category: { name: 'asc' } }, { name: 'asc' }],
      include: { category: true },
    });

    return uoms.map((u) => ({
      id: u.id,
      categoryId: u.categoryId,
      categoryName: u.category.name,
      name: u.name,
      uomType: u.uomType,
      factor: u.factor.toString(),
      rounding: u.rounding.toString(),
      isActive: u.isActive,
      createdAt: u.createdAt.toISOString(),
      updatedAt: u.updatedAt.toISOString(),
    }));
  }

  // ───────────── Supplier Info ─────────────

  async addSupplierInfo(data: CreateSupplierInfoInput) {
    const currency = await resolveActiveCurrency(this.prisma, data.currencyCode);
    const price = toDecimal(data.price ?? '0', 'قیمت تأمین‌کننده');
    assertCurrencyPrecision(price, currency.decimals, currency.code, 'قیمت تأمین‌کننده');

    const supplierInfo = await this.prisma.supplierInfo.create({
      data: {
        id: newId(),
        templateId: data.templateId ?? null,
        variantId: data.variantId ?? null,
        vendorId: data.vendorId,
        vendorName: data.vendorName,
        vendorProductCode: data.vendorProductCode ?? null,
        vendorProductName: data.vendorProductName ?? null,
        minQuantity: toDecimal(data.minQuantity ?? '1', 'حداقل مقدار'),
        currencyCode: currency.code,
        price,
        leadTimeDays: data.leadTimeDays ?? 1,
      },
      include: {
        currency: { select: { decimals: true } },
      },
    });

    return {
      id: supplierInfo.id,
      templateId: supplierInfo.templateId,
      variantId: supplierInfo.variantId,
      vendorId: supplierInfo.vendorId,
      vendorName: supplierInfo.vendorName,
      vendorProductCode: supplierInfo.vendorProductCode,
      vendorProductName: supplierInfo.vendorProductName,
      minQuantity: supplierInfo.minQuantity.toString(),
      currencyCode: supplierInfo.currencyCode,
      price: formatMoney(supplierInfo.price, supplierInfo.currency.decimals),
      leadTimeDays: supplierInfo.leadTimeDays,
      createdAt: supplierInfo.createdAt.toISOString(),
      updatedAt: supplierInfo.updatedAt.toISOString(),
    };
  }

  async removeSupplierInfo(id: string) {
    await this.prisma.supplierInfo.delete({
      where: { id },
    });
    return { success: true };
  }

  // ───────────── Product Variants ─────────────

  async create(data: CreateProductInput) {
    return this.txService.run(async () => {
      const existing = await this.prisma.product.findUnique({
        where: { code: data.code },
      });

      if (existing && !existing.deletedAt) {
        throw new ConflictException(`کالایی با کد «${data.code}» قبلاً ثبت شده است`);
      }

      const currency = await resolveActiveCurrency(this.prisma, data.currencyCode);
      const salesPrice = toDecimal(data.salesPrice ?? '0', 'قیمت فروش');
      const priceExtra = toDecimal(data.priceExtra ?? '0', 'مازاد قیمت');
      assertCurrencyPrecision(salesPrice, currency.decimals, currency.code, 'قیمت فروش');
      assertCurrencyPrecision(priceExtra, currency.decimals, currency.code, 'مازاد قیمت');

      const allowedUomIds = await this.validateSalesUoms(
        data.defaultSalesUomId,
        data.allowedSalesUomIds,
      );

      const product = await this.prisma.product.create({
        data: {
          id: newId(),
          templateId: data.templateId ?? null,
          code: data.code,
          name: data.name,
          category: data.category ?? ProductCategoryType.REBAR,
          mill: data.mill ?? '',
          standard: data.standard ?? 'A3',
          size: data.size ?? '',
          defaultSalesUomId: data.defaultSalesUomId,
          currencyCode: currency.code,
          salesPrice,
          priceExtra,
          barcode: data.barcode ?? null,
          salesUoms: {
            create: allowedUomIds.map((uomId) => ({ uomId })),
          },
        },
        include: this.productInclude,
      });

      return this.formatProduct(product);
    });
  }

  async findAll(query: ProductListQuery) {
    const where: Prisma.ProductWhereInput = {
      deletedAt: null,
    };

    if (query.templateId) {
      where.templateId = query.templateId;
    }

    if (query.category) {
      where.category = query.category;
    }

    if (query.mill?.trim()) {
      where.mill = { contains: query.mill.trim(), mode: 'insensitive' };
    }

    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { name: { contains: s, mode: 'insensitive' } },
        { code: { contains: s, mode: 'insensitive' } },
        { mill: { contains: s, mode: 'insensitive' } },
        { standard: { contains: s, mode: 'insensitive' } },
        { size: { contains: s } },
      ];
    }

    const items = await this.prisma.product.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: query.limit ?? 50,
      include: this.productInclude,
    });

    return items.map((item) => this.formatProduct(item));
  }

  async findById(id: string) {
    const product = await this.prisma.product.findFirst({
      where: { id, deletedAt: null },
      include: {
        ...this.productInclude,
        template: true,
        supplierInfos: { include: { currency: { select: { decimals: true } } } },
      },
    });

    if (!product) {
      throw new NotFoundException('کالای مورد نظر یافت نشد');
    }

    return this.formatProduct(product);
  }

  async update(id: string, data: UpdateProductInput) {
    return this.txService.run(async () => {
      const existing = await this.findById(id);

      if (data.code) {
        const dup = await this.prisma.product.findUnique({
          where: { code: data.code },
        });
        if (dup && dup.id !== id && !dup.deletedAt) {
          throw new ConflictException(`کالایی با کد «${data.code}» قبلاً ثبت شده است`);
        }
      }

      const currency = await resolveActiveCurrency(
        this.prisma,
        data.currencyCode ?? existing.currencyCode,
      );

      let salesPriceUpdate: Prisma.Decimal | undefined;
      if (data.salesPrice !== undefined) {
        salesPriceUpdate = toDecimal(data.salesPrice, 'قیمت فروش');
        assertCurrencyPrecision(salesPriceUpdate, currency.decimals, currency.code, 'قیمت فروش');
      }

      let priceExtraUpdate: Prisma.Decimal | undefined;
      if (data.priceExtra !== undefined) {
        priceExtraUpdate = toDecimal(data.priceExtra, 'مازاد قیمت');
        assertCurrencyPrecision(priceExtraUpdate, currency.decimals, currency.code, 'مازاد قیمت');
      }

      const nextDefaultUomId = data.defaultSalesUomId ?? existing.defaultSalesUomId;
      const nextAllowedInput = data.allowedSalesUomIds ?? existing.allowedSalesUomIds;
      let updatedAllowedUomIds: string[] | null = null;
      if (data.defaultSalesUomId !== undefined || data.allowedSalesUomIds !== undefined) {
        updatedAllowedUomIds = await this.validateSalesUoms(nextDefaultUomId, nextAllowedInput);
        await this.prisma.productSalesUom.deleteMany({ where: { productId: id } });
      }

      const updated = await this.prisma.product.update({
        where: { id },
        data: {
          ...(data.code !== undefined && { code: data.code }),
          ...(data.name !== undefined && { name: data.name }),
          ...(data.category !== undefined && { category: data.category }),
          ...(data.mill !== undefined && { mill: data.mill }),
          ...(data.standard !== undefined && { standard: data.standard }),
          ...(data.size !== undefined && { size: data.size }),
          ...(data.defaultSalesUomId !== undefined && {
            defaultSalesUomId: data.defaultSalesUomId,
          }),
          ...(data.currencyCode !== undefined && { currencyCode: currency.code }),
          ...(salesPriceUpdate !== undefined && { salesPrice: salesPriceUpdate }),
          ...(priceExtraUpdate !== undefined && { priceExtra: priceExtraUpdate }),
          ...(data.barcode !== undefined && { barcode: data.barcode }),
          ...(updatedAllowedUomIds !== null && {
            salesUoms: {
              create: updatedAllowedUomIds.map((uomId) => ({ uomId })),
            },
          }),
        },
        include: this.productInclude,
      });

      return this.formatProduct(updated);
    });
  }

  async delete(id: string) {
    await this.findById(id);

    await this.prisma.product.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return { success: true };
  }

  private formatTemplate(
    t: ProductTemplate & {
      category?: ProductCategory | null;
      uom?: Uom | null;
      purchaseUom?: Uom | null;
      currency?: { code: string; decimals: number } | null;
      variants?: ProductWithRelations[];
      supplierInfos?: Array<SupplierInfo & { currency?: { decimals: number } | null }>;
    },
  ) {
    const decimals = t.currency?.decimals ?? 0;

    return {
      id: t.id,
      name: t.name,
      type: t.type,
      invoicingPolicy: t.invoicingPolicy,
      categoryId: t.categoryId,
      categoryName: t.category?.name,
      defaultCode: t.defaultCode,
      barcode: t.barcode,
      currencyCode: t.currencyCode,
      salesPrice: formatMoney(t.salesPrice, decimals),
      costPrice: formatMoney(t.costPrice, decimals),
      uomId: t.uomId,
      uomName: t.uom?.name,
      purchaseUomId: t.purchaseUomId,
      purchaseUomName: t.purchaseUom?.name,
      canBeSold: t.canBeSold,
      canBePurchased: t.canBePurchased,
      descriptionSale: t.descriptionSale,
      descriptionPurchase: t.descriptionPurchase,
      internalNotes: t.internalNotes,
      weightKg: formatDecimalTrimmed(t.weightKg),
      isActive: t.isActive,
      variantsCount: t.variants?.length ?? 0,
      variants: t.variants?.map((v) => this.formatProduct(v)),
      supplierInfos: t.supplierInfos?.map((s) => ({
        id: s.id,
        vendorId: s.vendorId,
        vendorName: s.vendorName,
        price: formatMoney(s.price, s.currency?.decimals ?? decimals),
        currencyCode: s.currencyCode,
        minQuantity: s.minQuantity.toString(),
        leadTimeDays: s.leadTimeDays,
      })),
      createdAt: t.createdAt instanceof Date ? t.createdAt.toISOString() : t.createdAt,
      updatedAt: t.updatedAt instanceof Date ? t.updatedAt.toISOString() : t.updatedAt,
      deletedAt: t.deletedAt
        ? t.deletedAt instanceof Date
          ? t.deletedAt.toISOString()
          : t.deletedAt
        : null,
    };
  }

  private formatProduct(p: ProductWithRelations) {
    const decimals = p.currency?.decimals ?? 0;
    const allowedUoms = (p.salesUoms ?? []).map((su) => ({
      id: su.uom.id,
      name: su.uom.name,
      categoryId: su.uom.categoryId,
      categoryName: su.uom.category?.name,
    }));

    return {
      id: p.id,
      templateId: p.templateId ?? null,
      code: p.code,
      name: p.name,
      category: p.category,
      mill: p.mill,
      standard: p.standard,
      size: p.size,
      defaultSalesUomId: p.defaultSalesUomId,
      defaultSalesUom: p.defaultSalesUom
        ? {
            id: p.defaultSalesUom.id,
            name: p.defaultSalesUom.name,
            categoryId: p.defaultSalesUom.categoryId,
            categoryName: p.defaultSalesUom.category?.name,
          }
        : undefined,
      allowedSalesUomIds:
        allowedUoms.length > 0 ? allowedUoms.map((u) => u.id) : [p.defaultSalesUomId],
      allowedSalesUoms: allowedUoms,
      currencyCode: p.currencyCode,
      salesPrice: formatMoney(p.salesPrice, decimals),
      priceExtra: formatMoney(p.priceExtra, decimals),
      barcode: p.barcode ?? null,
      isActive: p.isActive,
      createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
      updatedAt: p.updatedAt instanceof Date ? p.updatedAt.toISOString() : p.updatedAt,
      deletedAt: p.deletedAt
        ? p.deletedAt instanceof Date
          ? p.deletedAt.toISOString()
          : p.deletedAt
        : null,
    };
  }
}
