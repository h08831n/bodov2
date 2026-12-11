import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { PortalService } from './portal.service';
import { Public } from '../../common/decorators/auth.decorators';
import { RateLimit } from '../../common/rate-limit';

@ApiTags('Customer Portal')
@Controller('v1/portal')
export class PortalController {
  constructor(private readonly portalService: PortalService) {}

  @Public()
  @RateLimit({ points: 30, durationSeconds: 60, keyPrefix: 'portal-order' })
  @Get('orders/:identifier')
  @ApiOperation({
    summary: 'مشاهده آنلاین پیش‌فاکتور یا سفارش توسط مشتری با توکن امن پورتال',
  })
  @ApiResponse({ status: 200, description: 'نمایش سند برای مشتری بدون شناسه‌های داخلی' })
  @ApiResponse({ status: 404, description: 'سفارش یافت نشد' })
  async getOrder(@Param('identifier') identifier: string) {
    return this.portalService.getOrderByToken(identifier);
  }
}
