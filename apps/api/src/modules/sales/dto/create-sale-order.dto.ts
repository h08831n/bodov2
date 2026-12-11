import { createZodDto } from 'nestjs-zod';
import {
  CreatePortalLinkInputSchema,
  CreateSaleOrderInputSchema,
  SaleOrderListQuerySchema,
} from '@bodo/contracts';

export class CreateSaleOrderDto extends createZodDto(CreateSaleOrderInputSchema) {}
export class SaleOrderListQueryDto extends createZodDto(SaleOrderListQuerySchema) {}
export class CreatePortalLinkDto extends createZodDto(CreatePortalLinkInputSchema) {}
