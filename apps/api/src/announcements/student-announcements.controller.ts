import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtPayload } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AnnouncementsService } from './announcements.service';

@ApiTags('announcements')
@Controller('student/announcements')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class StudentAnnouncementsController {
  constructor(private readonly announcementsService: AnnouncementsService) {}

  @Get()
  @RequirePermissions('learning.access')
  list(@CurrentUser() user: JwtPayload, @Query('organizationId') organizationId?: string) {
    return this.announcementsService.listForStudent(user, organizationId);
  }
}
