import { Module, OnModuleInit } from '@nestjs/common';
import { PurchasesController } from './purchases.controller';
import { PurchasesService } from './purchases.service';
import { PermissionRegistry } from '../../common/permissions/permission-registry';

export const PURCHASES_PERMISSIONS = [
  {
    code: 'purchase.read',
    resource: 'purchase',
    action: 'read',
    module: 'purchases',
    label: 'مشاهده سفارش‌های خرید و استعلام‌ها',
  },
  {
    code: 'purchase.create',
    resource: 'purchase',
    action: 'create',
    module: 'purchases',
    label: 'ثبت سفارش خرید، استعلام و تخصیص',
  },
  {
    code: 'purchase.update',
    resource: 'purchase',
    action: 'update',
    module: 'purchases',
    label: 'ویرایش سفارش خرید و آزادسازی تخصیص',
  },
  {
    code: 'purchase.delete',
    resource: 'purchase',
    action: 'delete',
    module: 'purchases',
    label: 'حذف سفارش خرید',
  },
];

@Module({
  controllers: [PurchasesController],
  providers: [PurchasesService],
  exports: [PurchasesService],
})
export class PurchasesModule implements OnModuleInit {
  onModuleInit(): void {
    try {
      PermissionRegistry.registerPermissions(PURCHASES_PERMISSIONS);
    } catch {
      // Already registered in shared test context
    }
  }
}
