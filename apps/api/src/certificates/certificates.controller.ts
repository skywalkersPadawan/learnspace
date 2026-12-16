import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtPayload } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { CertificatesService } from './certificates.service';
import { UpsertCertificateTemplateDto } from './dto/upsert-template.dto';

@ApiTags('certificates')
@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class CertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @Get('certificate-templates')
  @RequirePermissions('certificates.issue')
  listTemplates(@CurrentUser() user: JwtPayload, @Query('organizationId') organizationId?: string) {
    return this.certificatesService.listTemplates(user, organizationId);
  }

  @Post('certificate-templates')
  @RequirePermissions('certificates.issue')
  createTemplate(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpsertCertificateTemplateDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.certificatesService.createTemplate(user, dto, organizationId);
  }

  @Get('certificates')
  @RequirePermissions('certificates.issue', 'reports.read')
  listIssued(
    @CurrentUser() user: JwtPayload,
    @Query() query: PaginationQueryDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.certificatesService.listIssued(user, organizationId, query.page, query.pageSize);
  }

  @Post('certificates/:certificateId/retry')
  @RequirePermissions('certificates.issue')
  retry(
    @CurrentUser() user: JwtPayload,
    @Param('certificateId') certificateId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.certificatesService.retryCertificate(user, certificateId, organizationId);
  }

  @Get('student/certificates')
  @RequirePermissions('learning.access')
  listMine(@CurrentUser() user: JwtPayload, @Query('organizationId') organizationId?: string) {
    return this.certificatesService.listForStudent(user, organizationId);
  }

  @Post('student/certificates/:certificateId/retry')
  @RequirePermissions('learning.access')
  retryMine(
    @CurrentUser() user: JwtPayload,
    @Param('certificateId') certificateId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.certificatesService.retryStudentCertificate(user, certificateId, organizationId);
  }

  @Get('student/certificates/:certificateId')
  @RequirePermissions('learning.access')
  getMine(
    @CurrentUser() user: JwtPayload,
    @Param('certificateId') certificateId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.certificatesService.getStudentCertificate(user, certificateId, organizationId);
  }
}
