import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtPayload } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { paginationSkipTake } from '../common/dto/pagination.dto';
import { resolveOrganizationId } from '../common/org.util';
import { PrismaService } from '../prisma/prisma.service';
import { ListAuditLogsQueryDto } from './dto/list-audit-logs-query.dto';

@ApiTags('audit')
@Controller('audit-logs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermissions('settings.manage')
  async list(
    @CurrentUser() user: JwtPayload,
    @Query() query: ListAuditLogsQueryDto,
    @Query('organizationId') organizationId?: string,
  ) {
    const orgId = resolveOrganizationId(user, organizationId);
    const { skip, take } = paginationSkipTake(query.page, query.pageSize);

    const where = {
      organizationId: orgId,
      ...(query.action ? { action: query.action } : {}),
      ...(query.entityType ? { entityType: query.entityType } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          actor: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items,
      page: query.page ?? 1,
      pageSize: take,
      total,
      totalPages: Math.max(1, Math.ceil(total / take)),
    };
  }
}
