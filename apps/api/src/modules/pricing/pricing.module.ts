import { Module, OnModuleInit } from '@nestjs/common';
import { PricingController } from './pricing.controller';
import { PricingService } from './pricing.service';
import { PermissionRegistry } from '../../common/permissions/permission-registry';

export const PRICING_PERMISSIONS = [
  {
    code: 'pricing.read',
    resource: 'pricing',
    action: 'read',
    module: 'pricing',
    label: 'مشاهده تابلوی قیمت روز',
  },
  {
    code: 'pricing.create',
    resource: 'pricing',
    action: 'create',
    module: 'pricing',
    label: 'ثبت قیمت روزانه',
  },
  {
    code: 'pricing.update',
    resource: 'pricing',
    action: 'update',
    module: 'pricing',
    label: 'ویرایش قیمت روزانه',
  },
  {
    code: 'pricing.delete',
    resource: 'pricing',
    action: 'delete',
    module: 'pricing',
    label: 'حذف قیمت روزانه',
  },
];

@Module({
  controllers: [PricingController],
  providers: [PricingService],
  exports: [PricingService],
})
export class PricingModule implements OnModuleInit {
  onModuleInit(): void {
    try {
      PermissionRegistry.registerPermissions(PRICING_PERMISSIONS);
    } catch {
      // Already registered in shared test context
    }
  }
}
