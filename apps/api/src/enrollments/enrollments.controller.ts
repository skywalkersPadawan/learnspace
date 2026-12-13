import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtPayload } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';
import { ListEnrollmentsQueryDto } from './dto/list-enrollments-query.dto';
import { UpdateEnrollmentDto } from './dto/update-enrollment.dto';
import { EnrollmentsService } from './enrollments.service';

@ApiTags('enrollments')
@Controller('enrollments')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class EnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  @Get()
  @RequirePermissions('enrollments.read')
  list(
    @CurrentUser() user: JwtPayload,
    @Query() query: ListEnrollmentsQueryDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.enrollmentsService.list(user, query, organizationId);
  }

  @Get(':enrollmentId')
  @RequirePermissions('enrollments.read')
  getOne(
    @CurrentUser() user: JwtPayload,
    @Param('enrollmentId') enrollmentId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.enrollmentsService.getOne(user, enrollmentId, organizationId);
  }

  @Patch(':enrollmentId')
  @RequirePermissions('enrollments.manage')
  update(
    @CurrentUser() user: JwtPayload,
    @Param('enrollmentId') enrollmentId: string,
    @Body() dto: UpdateEnrollmentDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.enrollmentsService.update(user, enrollmentId, dto, organizationId);
  }

  @Post()
  @RequirePermissions('enrollments.manage')
  createManual(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateEnrollmentDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.enrollmentsService.createManual(user, dto, organizationId);
  }
}
