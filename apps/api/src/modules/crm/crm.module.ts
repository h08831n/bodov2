import { Module, OnModuleInit } from '@nestjs/common';
import { CrmController } from './crm.controller';
import { CrmService } from './crm.service';
import { SalesModule } from '../sales';
import { PermissionRegistry } from '../../common/permissions/permission-registry';

export const CRM_PERMISSIONS = [
  {
    code: 'crm.read',
    resource: 'crm',
    action: 'read',
    module: 'crm',
    label: 'مشاهده فرصت‌های فروش',
  },
  {
    code: 'crm.create',
    resource: 'crm',
    action: 'create',
    module: 'crm',
    label: 'ایجاد فرصت فروش',
  },
  {
    code: 'crm.update',
    resource: 'crm',
    action: 'update',
    module: 'crm',
    label: 'ویرایش و تغییر مرحله فرصت فروش',
  },
  { code: 'crm.delete', resource: 'crm', action: 'delete', module: 'crm', label: 'حذف فرصت فروش' },
];

@Module({
  imports: [SalesModule],
  controllers: [CrmController],
  providers: [CrmService],
  exports: [CrmService],
})
export class CrmModule implements OnModuleInit {
  onModuleInit(): void {
    try {
      PermissionRegistry.registerPermissions(CRM_PERMISSIONS);
    } catch {
      // Already registered in shared test context
    }
  }
}
