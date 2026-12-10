import { Module, OnModuleInit } from '@nestjs/common';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';
import { TenancyModule } from '../../infra/tenancy';
import { PermissionRegistry } from '../../common/permissions/permission-registry';

export const SALES_PERMISSIONS = [
  {
    code: 'sale.read',
    resource: 'sale',
    action: 'read',
    module: 'sales',
    label: 'مشاهده پیش‌فاکتورها و سفارش‌های فروش',
  },
  {
    code: 'sale.create',
    resource: 'sale',
    action: 'create',
    module: 'sales',
    label: 'ثبت پیش‌فاکتور فروش',
  },
  {
    code: 'sale.update',
    resource: 'sale',
    action: 'update',
    module: 'sales',
    label: 'ویرایش، تایید و اشتراک‌گذاری سفارش فروش',
  },
  {
    code: 'sale.delete',
    resource: 'sale',
    action: 'delete',
    module: 'sales',
    label: 'حذف پیش‌فاکتور فروش',
  },
];

@Module({
  imports: [TenancyModule],
  controllers: [SalesController],
  providers: [SalesService],
  exports: [SalesService],
})
export class SalesModule implements OnModuleInit {
  onModuleInit(): void {
    try {
      PermissionRegistry.registerPermissions(SALES_PERMISSIONS);
    } catch {
      // Already registered in shared test context
    }
  }
}
