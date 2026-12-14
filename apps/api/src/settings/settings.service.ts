import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { JwtPayload } from '../auth/auth.types';
import { AuditService } from '../audit/audit.service';
import { resolveOrganizationId } from '../common/org.util';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { UpdateRolePermissionsDto } from './dto/update-role-permissions.dto';

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getOrganization(user: JwtPayload, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const organization = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: {
        id: true,
        name: true,
        slug: true,
        logoFileId: true,
        settings: true,
        status: true,
        updatedAt: true,
      },
    });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }
    return organization;
  }

  async updateOrganization(
    user: JwtPayload,
    dto: UpdateOrganizationDto,
    organizationId?: string,
  ) {
    const orgId = resolveOrganizationId(user, organizationId);
    if (dto.logoFileId) {
      const file = await this.prisma.uploadedFile.findFirst({
        where: { id: dto.logoFileId, organizationId: orgId },
      });
      if (!file) {
        throw new BadRequestException('Logo file not found');
      }
    }

    const organization = await this.prisma.organization.update({
      where: { id: orgId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.settings !== undefined
          ? { settings: dto.settings as Prisma.InputJsonValue }
          : {}),
        ...(dto.logoFileId !== undefined ? { logoFileId: dto.logoFileId } : {}),
      },
      select: {
        id: true,
        name: true,
        slug: true,
        logoFileId: true,
        settings: true,
        status: true,
        updatedAt: true,
      },
    });

    await this.audit.log({
      organizationId: orgId,
      actorId: user.sub,
      action: 'settings.organization.updated',
      entityType: 'organization',
      entityId: orgId,
      metadata: { fields: Object.keys(dto) },
    });

    return organization;
  }

  async listRoles(user: JwtPayload, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const roles = await this.prisma.role.findMany({
      where: { organizationId: orgId },
      orderBy: { name: 'asc' },
      include: {
        rolePermissions: {
          include: { permission: { select: { key: true, description: true } } },
        },
        _count: { select: { userRoles: true } },
      },
    });
    return roles.map((role) => ({
      id: role.id,
      key: role.key,
      name: role.name,
      memberCount: role._count.userRoles,
      permissions: role.rolePermissions.map((rp) => rp.permission),
    }));
  }

  async listAllPermissions() {
    return this.prisma.permission.findMany({
      orderBy: { key: 'asc' },
      select: { key: true, description: true },
    });
  }

  async updateRolePermissions(
    user: JwtPayload,
    roleId: string,
    dto: UpdateRolePermissionsDto,
    organizationId?: string,
  ) {
    const orgId = resolveOrganizationId(user, organizationId);
    const role = await this.prisma.role.findFirst({
      where: { id: roleId, organizationId: orgId },
    });
    if (!role) {
      throw new NotFoundException('Role not found');
    }
    if (role.key === 'super_admin' || role.key === 'org_admin') {
      throw new BadRequestException('This role cannot be modified from the organization UI');
    }

    const permissions = await this.prisma.permission.findMany({
      where: { key: { in: dto.permissionKeys } },
    });
    if (permissions.length !== dto.permissionKeys.length) {
      throw new BadRequestException('One or more permission keys are invalid');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId } });
      await tx.rolePermission.createMany({
        data: permissions.map((p) => ({ roleId, permissionId: p.id })),
      });
    });

    await this.audit.log({
      organizationId: orgId,
      actorId: user.sub,
      action: 'settings.role.permissions.updated',
      entityType: 'role',
      entityId: roleId,
      metadata: { permissionKeys: dto.permissionKeys },
    });

    return this.listRoles(user, organizationId);
  }
}