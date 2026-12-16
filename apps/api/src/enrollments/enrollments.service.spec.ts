import { ConflictException } from '@nestjs/common';
import { CourseStatus } from '@prisma/client';
import { EnrollmentsService } from './enrollments.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { JwtPayload } from '../auth/auth.types';

describe('EnrollmentsService uniqueness', () => {
  const audit = { log: jest.fn() } as unknown as AuditService;

  const adminUser: JwtPayload = {
    sub: 'admin-1',
    email: 'admin@apex.local',
    organizationId: 'org-1',
    roles: ['org_admin'],
    permissions: ['enrollments.manage'],
  };

  it('blocks duplicate manual enrollments for the same student and course', async () => {
    const tx = {
      enrollment: { findFirst: jest.fn().mockResolvedValue({ id: 'existing' }) },
    };
    const prisma = {
      course: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'course-1',
          organizationId: 'org-1',
          status: CourseStatus.published,
        }),
      },
      user: {
        findFirst: jest.fn().mockResolvedValue({ id: 'student-1', organizationId: 'org-1' }),
      },
      $transaction: jest.fn((fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;

    const service = new EnrollmentsService(prisma, audit);

    await expect(
      service.createManual(adminUser, { courseId: 'course-1', studentId: 'student-1' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
