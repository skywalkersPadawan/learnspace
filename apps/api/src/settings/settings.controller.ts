import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtPayload } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { UpdateRolePermissionsDto } from './dto/update-role-permissions.dto';
import { SettingsService } from './settings.service';

@ApiTags('settings')
@Controller('settings')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get('organization')
  @RequirePermissions('settings.manage')
  getOrganization(
    @CurrentUser() user: JwtPayload,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.settingsService.getOrganization(user, organizationId);
  }

  @Patch('organization')
  @RequirePermissions('settings.manage')
  updateOrganization(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateOrganizationDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.settingsService.updateOrganization(user, dto, organizationId);
  }

  @Get('roles')
  @RequirePermissions('settings.manage')
  listRoles(@CurrentUser() user: JwtPayload, @Query('organizationId') organizationId?: string) {
    return this.settingsService.listRoles(user, organizationId);
  }

  @Get('permissions')
  @RequirePermissions('settings.manage')
  listPermissions() {
    return this.settingsService.listAllPermissions();
  }

  @Patch('roles/:roleId/permissions')
  @RequirePermissions('roles.manage')
  updateRolePermissions(
    @CurrentUser() user: JwtPayload,
    @Param('roleId') roleId: string,
    @Body() dto: UpdateRolePermissionsDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.settingsService.updateRolePermissions(user, roleId, dto, organizationId);
  }
}
