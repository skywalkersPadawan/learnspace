import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtPayload } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { AnnouncementsService } from './announcements.service';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';

@ApiTags('announcements')
@Controller('announcements')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class AnnouncementsController {
  constructor(private readonly announcementsService: AnnouncementsService) {}

  @Get()
  @RequirePermissions('courses.manage')
  list(
    @CurrentUser() user: JwtPayload,
    @Query() query: PaginationQueryDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.announcementsService.list(user, organizationId, query.page, query.pageSize);
  }

  @Post()
  @RequirePermissions('courses.manage')
  create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateAnnouncementDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.announcementsService.create(user, dto, organizationId);
  }

  @Get(':announcementId')
  @RequirePermissions('courses.manage')
  getOne(
    @CurrentUser() user: JwtPayload,
    @Param('announcementId') announcementId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.announcementsService.getOne(user, announcementId, organizationId);
  }
}
