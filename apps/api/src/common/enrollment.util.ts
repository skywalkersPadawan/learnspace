import { ForbiddenException } from '@nestjs/common';
import { EnrollmentStatus, Prisma } from '@prisma/client';
import { JwtPayload } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { resolveOrganizationId } from './org.util';

const activeEnrollmentInclude = {
  courseProgress: true,
} satisfies Prisma.EnrollmentInclude;

export type ActiveEnrollment = Prisma.EnrollmentGetPayload<{
  include: typeof activeEnrollmentInclude;
}>;

export async function requireActiveEnrollment(
  prisma: PrismaService,
  user: JwtPayload,
  courseId: string,
  organizationId?: string,
): Promise<ActiveEnrollment> {
  const orgId = resolveOrganizationId(user, organizationId);
  const enrollment = await prisma.enrollment.findFirst({
    where: {
      organizationId: orgId,
      courseId,
      studentId: user.sub,
      status: { in: [EnrollmentStatus.active, EnrollmentStatus.completed] },
      accessGranted: true,
    },
    include: activeEnrollmentInclude,
  });
  if (!enrollment) {
    throw new ForbiddenException('You must be enrolled to access this course');
  }
  return enrollment;
}
