import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtPayload } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UsersService } from './users.service';

@ApiTags('users')
@Controller('users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @RequirePermissions('users.manage')
  listPeople(
    @CurrentUser() user: JwtPayload,
    @Query() query: ListUsersQueryDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.usersService.listPeople(user, query, organizationId);
  }

  @Get(':userId')
  @RequirePermissions('users.manage')
  getPerson(
    @CurrentUser() user: JwtPayload,
    @Param('userId') userId: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.usersService.getPersonProfile(user, userId, organizationId);
  }
}
