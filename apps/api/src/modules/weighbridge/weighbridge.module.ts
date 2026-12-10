import { Module, OnModuleInit } from '@nestjs/common';
import { WeighbridgeService } from './weighbridge.service';
import { WeighbridgeController } from './weighbridge.controller';
import { PermissionRegistry } from '../../common/permissions/permission-registry';

export const WEIGHBRIDGE_PERMISSIONS = [
  {
    code: 'weighbridge.read',
    resource: 'weighbridge',
    action: 'read',
    module: 'weighbridge',
    label: 'مشاهده قبوض باسکول',
  },
  {
    code: 'weighbridge.create',
    resource: 'weighbridge',
    action: 'create',
    module: 'weighbridge',
    label: 'ثبت قبض باسکول',
  },
  {
    code: 'weighbridge.update',
    resource: 'weighbridge',
    action: 'update',
    module: 'weighbridge',
    label: 'ویرایش قبض باسکول',
  },
  {
    code: 'weighbridge.delete',
    resource: 'weighbridge',
    action: 'delete',
    module: 'weighbridge',
    label: 'حذف قبض باسکول',
  },
];

@Module({
  controllers: [WeighbridgeController],
  providers: [WeighbridgeService],
  exports: [WeighbridgeService],
})
export class WeighbridgeModule implements OnModuleInit {
  onModuleInit(): void {
    try {
      PermissionRegistry.registerPermissions(WEIGHBRIDGE_PERMISSIONS);
    } catch {
      // Already registered in shared test context
    }
  }
}
