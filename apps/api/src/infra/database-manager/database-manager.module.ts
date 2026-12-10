import { Module } from '@nestjs/common';
import { DatabaseManagerService } from './database-manager.service';
import { DatabaseManagerController } from './database-manager.controller';
import { PublicTenantController } from './public-tenant.controller';
import { JobQueueService } from './job-queue.service';
import { PgToolsModule } from '../pg-tools';
import { ZipService } from '../backup';
import { TenancyModule } from '../tenancy';
import { ConfigStoreModule } from '../config-store';
import { AdminModule } from '../admin';

@Module({
  imports: [PgToolsModule, TenancyModule, ConfigStoreModule, AdminModule],
  controllers: [DatabaseManagerController, PublicTenantController],
  providers: [DatabaseManagerService, JobQueueService, ZipService],
  exports: [DatabaseManagerService, JobQueueService, ZipService],
})
export class DatabaseManagerModule {}
