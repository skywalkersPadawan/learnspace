import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { JwtPayload } from '../auth/auth.types';

/** Resolves the tenant organization for org-scoped admin APIs. */
export function resolveOrganizationId(
  user: JwtPayload,
  queryOrganizationId?: string,
): string {
  if (user.organizationId) {
    return user.organizationId;
  }
  if (user.roles.includes('super_admin')) {
    if (queryOrganizationId) {
      return queryOrganizationId;
    }
    throw new BadRequestException(
      'Super admin requests must include organizationId query parameter',
    );
  }
  throw new ForbiddenException('Organization context is required for this action');
}