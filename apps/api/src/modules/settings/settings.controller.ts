import {
  Controller,
  Get,
  Patch,
  Post,
  Delete,
  Body,
  Param,
  UseInterceptors,
  UploadedFile,
  ParseUUIDPipe,
  Res,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { SettingsService } from './settings.service';
import {
  CreateInvoiceShareLinkDto,
  UpdateCompanySettingsDto,
} from './dto/update-company-settings.dto';
import { CurrentUser, Public, RequirePermission } from '../../common/decorators/auth.decorators';
import { RateLimit } from '../../common/rate-limit';
import { AccessTokenClaims } from '../../common/auth/token.service';

@ApiTags('Settings')
@ApiBearerAuth()
@Controller('v1/settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get('company')
  @RequirePermission('company.read')
  @ApiOperation({ summary: 'دریافت مشخصات ثبتی، بانکی و تنظیمات پیش‌فرض مالیاتی شرکت' })
  @ApiResponse({ status: 200, description: 'مشخصات شرکت با موفقیت دریافت شد' })
  async getCompanySettings() {
    return this.settingsService.getSettings();
  }

  @Patch('company')
  @RequirePermission('company.manage')
  @ApiOperation({ summary: 'به‌روزرسانی تنظیمات ثبتی، بانکی و مالیاتی شرکت' })
  @ApiResponse({ status: 200, description: 'تنظیمات با موفقیت ذخیره شد' })
  async updateCompanySettings(@Body() body: UpdateCompanySettingsDto) {
    return this.settingsService.updateSettings(body);
  }

  @Post('company/logo')
  @RequirePermission('company.manage')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 2 * 1024 * 1024 },
    }),
  )
  @ApiOperation({ summary: 'آپلود لوگوی شرکت در filestore اختصاصی شرکت' })
  async uploadCompanyLogo(
    @UploadedFile() file: { buffer?: Buffer; mimetype?: string; originalname?: string } | undefined,
  ) {
    return this.settingsService.uploadCompanyLogo(file);
  }

  @Get('company/logo')
  @RequirePermission('company.read')
  @ApiOperation({ summary: 'دریافت فایل لوگوی شرکت از filestore' })
  async getCompanyLogo(@Res() res: Response) {
    const { buffer, mimeType } = await this.settingsService.getCompanyLogoFile();
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(buffer);
  }

  @Get('official-invoice/shared/:token')
  @Public()
  @RateLimit({ points: 30, durationSeconds: 60, keyPrefix: 'invoice-share' })
  @ApiOperation({
    summary: 'مشاهده فاکتور رسمی از طریق لینک اشتراک عمومی مشتری (با توکن امن و قابل ابطال)',
  })
  @ApiResponse({ status: 200, description: 'فاکتور رسمی اشتراکی' })
  @ApiResponse({ status: 404, description: 'فاکتور یافت نشد' })
  async getSharedOfficialInvoice(@Param('token') token: string) {
    return this.settingsService.getSharedOfficialInvoice(token);
  }

  @Get('official-invoice/:orderId')
  @RequirePermission('sale.read')
  @ApiOperation({
    summary: 'صدور ساختار داده فاکتور رسمی منطبق با ماده ۱۶۹ مکرر سازمان امور مالیاتی',
  })
  @ApiResponse({ status: 200, description: 'داده‌های فاکتور رسمی با موفقیت تولید شد' })
  @ApiResponse({ status: 404, description: 'سفارش مورد نظر یافت نشد' })
  async getOfficialInvoiceData(@Param('orderId') orderId: string) {
    return this.settingsService.getOfficialInvoiceData(orderId);
  }

  @Post('official-invoice/:orderId/share')
  @RequirePermission('sale.update')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'ایجاد لینک اشتراک فاکتور رسمی با توکن تصادفی و زمان انقضا' })
  async createInvoiceShareLink(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() body: CreateInvoiceShareLinkDto,
    @CurrentUser() user: AccessTokenClaims | null,
  ) {
    return this.settingsService.createInvoiceShareLink(
      orderId,
      body?.expiresInHours ?? 72,
      user?.sub,
    );
  }

  @Get('official-invoice/:orderId/shares')
  @RequirePermission('sale.read')
  @ApiOperation({ summary: 'فهرست لینک‌های اشتراک صادرشده برای فاکتور رسمی' })
  async listInvoiceShareLinks(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.settingsService.listInvoiceShareLinks(orderId);
  }

  @Delete('official-invoice/shares/:shareId')
  @RequirePermission('sale.update')
  @ApiOperation({ summary: 'ابطال لینک اشتراک فاکتور رسمی' })
  async revokeInvoiceShareLink(@Param('shareId', ParseUUIDPipe) shareId: string) {
    return this.settingsService.revokeInvoiceShareLink(shareId);
  }
}
