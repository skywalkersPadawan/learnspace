import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtPayload } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { UpdateNotificationPreferenceDto } from './dto/update-notification-preference.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@Controller('notifications')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get('preferences')
  listPreferences(@CurrentUser() user: JwtPayload) {
    return this.notificationsService.listPreferences(user);
  }

  @Patch('preferences')
  updatePreference(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateNotificationPreferenceDto,
  ) {
    return this.notificationsService.upsertPreference(user, dto);
  }

  @Get()
  list(
    @CurrentUser() user: JwtPayload,
    @Query() query: PaginationQueryDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.notificationsService.list(user, organizationId, query.page, query.pageSize);
  }

  @Post('read-all')
  markAllRead(@CurrentUser() user: JwtPayload, @Query('organizationId') organizationId?: string) {
    return this.notificationsService.markAllRead(user, organizationId);
  }

  @Patch(':notificationId/read')
  markRead(
    @CurrentUser() user: JwtPayload,
    @Param('notificationId') notificationId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.notificationsService.markRead(user, notificationId, organizationId);
  }
}