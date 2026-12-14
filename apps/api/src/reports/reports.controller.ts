import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtPayload } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { ExportReportDto } from './dto/export-report.dto';
import { ReportFiltersQueryDto } from './dto/report-filters-query.dto';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@Controller('reports')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('enrollments/summary')
  @RequirePermissions('reports.read')
  enrollmentSummary(
    @CurrentUser() user: JwtPayload,
    @Query() query: ReportFiltersQueryDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.reportsService.enrollmentSummary(user, query, organizationId);
  }

  @Get('certificates/summary')
  @RequirePermissions('reports.read')
  certificateSummary(
    @CurrentUser() user: JwtPayload,
    @Query() query: ReportFiltersQueryDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.reportsService.certificateSummary(user, query, organizationId);
  }

  @Post('export')
  @RequirePermissions('reports.read')
  export(
    @CurrentUser() user: JwtPayload,
    @Body() dto: ExportReportDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.reportsService.queueExport(user, dto, organizationId);
  }
}
