import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('admin')
@Controller('admin')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('overview')
  @RequirePermissions('users.manage')
  async overview() {
    const [users, courses, organizations] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.course.count(),
      this.prisma.organization.count(),
    ]);

    return {
      message: 'Admin overview',
      metrics: {
        users,
        courses,
        organizations,
      },
      note: 'Full dashboard widgets arrive in Phase 2',
    };
  }
}
