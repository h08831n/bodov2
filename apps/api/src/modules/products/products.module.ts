import { Module, OnModuleInit } from '@nestjs/common';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { TenancyModule } from '../../infra/tenancy';
import { PermissionRegistry } from '../../common/permissions/permission-registry';

export const PRODUCTS_PERMISSIONS = [
  {
    code: 'product.read',
    resource: 'product',
    action: 'read',
    module: 'products',
    label: 'مشاهده کالاها و واحدها',
  },
  {
    code: 'product.create',
    resource: 'product',
    action: 'create',
    module: 'products',
    label: 'ایجاد کالا و الگو',
  },
  {
    code: 'product.update',
    resource: 'product',
    action: 'update',
    module: 'products',
    label: 'ویرایش کالا و الگو',
  },
  {
    code: 'product.delete',
    resource: 'product',
    action: 'delete',
    module: 'products',
    label: 'حذف کالا و الگو',
  },
];

@Module({
  imports: [TenancyModule],
  controllers: [ProductsController],
  providers: [ProductsService],
  exports: [ProductsService],
})
export class ProductsModule implements OnModuleInit {
  onModuleInit(): void {
    try {
      PermissionRegistry.registerPermissions(PRODUCTS_PERMISSIONS);
    } catch {
      // Already registered in shared test context
    }
  }
}
