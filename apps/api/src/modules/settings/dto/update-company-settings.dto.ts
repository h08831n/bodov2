import { createZodDto } from 'nestjs-zod';
import {
  CreateInvoiceShareLinkInputSchema,
  UpdateCompanySettingsInputSchema,
} from '@bodo/contracts';

export class UpdateCompanySettingsDto extends createZodDto(UpdateCompanySettingsInputSchema) {}
export class CreateInvoiceShareLinkDto extends createZodDto(CreateInvoiceShareLinkInputSchema) {}
