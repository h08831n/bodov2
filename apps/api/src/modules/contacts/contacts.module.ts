import { Module, OnModuleInit } from '@nestjs/common';
import { ContactsController } from './contacts.controller';
import { ContactsService } from './contacts.service';
import { TenancyModule } from '../../infra/tenancy';
import { PermissionRegistry } from '../../common/permissions/permission-registry';

export const CONTACTS_PERMISSIONS = [
  {
    code: 'contact.read',
    resource: 'contact',
    action: 'read',
    module: 'contacts',
    label: 'مشاهده مخاطبان',
  },
  {
    code: 'contact.create',
    resource: 'contact',
    action: 'create',
    module: 'contacts',
    label: 'ایجاد مخاطب',
  },
  {
    code: 'contact.update',
    resource: 'contact',
    action: 'update',
    module: 'contacts',
    label: 'ویرایش مخاطب',
  },
  {
    code: 'contact.delete',
    resource: 'contact',
    action: 'delete',
    module: 'contacts',
    label: 'حذف مخاطب',
  },
];

@Module({
  imports: [TenancyModule],
  controllers: [ContactsController],
  providers: [ContactsService],
  exports: [ContactsService],
})
export class ContactsModule implements OnModuleInit {
  onModuleInit(): void {
    try {
      PermissionRegistry.registerPermissions(CONTACTS_PERMISSIONS);
    } catch {
      // Already registered in shared test context
    }
  }
}
