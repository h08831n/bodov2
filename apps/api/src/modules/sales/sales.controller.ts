import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { SalesService } from './sales.service';
import {
  CreateSaleOrderDto,
  SaleOrderListQueryDto,
  CreatePortalLinkDto,
} from './dto/create-sale-order.dto';
import { UpdateSaleOrderDto } from './dto/update-sale-order.dto';
import { TransitionStageDto } from './dto/transition-stage.dto';
import { CurrentUser, RequirePermission } from '../../common/decorators/auth.decorators';
import { AccessTokenClaims } from '../../common/auth/token.service';

@ApiTags('Sales')
@ApiBearerAuth()
@Controller('v1/sales')
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  @Post('quotations')
  @RequirePermission('sale.create')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'ثبت پیش‌فاکتور فروش جدید آهن‌آلات' })
  @ApiResponse({ status: 201, description: 'پیش‌فاکتور با موفقیت صادر شد' })
  async create(@Body() body: CreateSaleOrderDto, @CurrentUser() user: AccessTokenClaims | null) {
    const salesperson = user ? { id: user.sub, name: 'کارشناس فروش' } : undefined;
    return this.salesService.create(body, salesperson);
  }

  @Get('quotations')
  @RequirePermission('sale.read')
  @ApiOperation({ summary: 'لیست پیش‌فاکتورها و سفارش‌های فروش با فیلتر مرحله و ارز' })
  async findAll(@Query() query: SaleOrderListQueryDto) {
    return this.salesService.findAll(query);
  }

  @Get('reports/by-currency')
  @RequirePermission('sale.read')
  @ApiOperation({ summary: 'گزارش فروش به تفکیک ارز (بدون جمع‌زدن ارزهای متفاوت)' })
  async getCurrencyReport(@Query('currencyCode') currencyCode?: string) {
    return this.salesService.getCurrencyReport(currencyCode);
  }

  @Get('quotations/:id')
  @RequirePermission('sale.read')
  @ApiOperation({ summary: 'مشاهده جزییات پیش‌فاکتور و اقلام آن' })
  async findById(@Param('id', ParseUUIDPipe) id: string) {
    return this.salesService.findById(id);
  }

  @Patch('quotations/:id')
  @RequirePermission('sale.update')
  @ApiOperation({ summary: 'ویرایش اقلام یا توضیحات پیش‌فاکتور' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateSaleOrderDto) {
    return this.salesService.update(id, body);
  }

  @Post('quotations/:id/transition')
  @RequirePermission('sale.update')
  @ApiOperation({ summary: 'تغییر مرحله پیش‌فاکتور (ارسال، تایید و تبدیل به سفارش، باخت، لغو)' })
  async transitionStage(@Param('id', ParseUUIDPipe) id: string, @Body() body: TransitionStageDto) {
    return this.salesService.transitionStage(id, body);
  }

  @Post('quotations/:id/confirm')
  @RequirePermission('sale.update')
  @ApiOperation({ summary: 'تأیید پیش‌فاکتور و تبدیل به سفارش قطعی (SO)' })
  async confirmQuotation(@Param('id', ParseUUIDPipe) id: string) {
    return this.salesService.confirmQuotation(id);
  }

  @Post('quotations/:id/portal-link')
  @RequirePermission('sale.update')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'تولید لینک امن پورتال مشتری با توکن تصادفی و انقضا' })
  async createPortalLink(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreatePortalLinkDto,
  ) {
    return this.salesService.createPortalLink(id, body?.expiresInHours);
  }

  @Delete('quotations/:id/portal-link')
  @RequirePermission('sale.update')
  @ApiOperation({ summary: 'ابطال لینک پورتال مشتری برای سفارش' })
  async revokePortalLink(@Param('id', ParseUUIDPipe) id: string) {
    return this.salesService.revokePortalLink(id);
  }
}
