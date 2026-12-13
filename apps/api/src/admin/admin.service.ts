import { Injectable } from '@nestjs/common';
import { JwtPayload } from '../auth/auth.types';
import { resolveOrganizationId } from '../common/org.util';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(user: JwtPayload, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);

    const studentRole = await this.prisma.role.findFirst({
      where: { key: 'student', organizationId: null },
    });
    const instructorRole = await this.prisma.role.findFirst({
      where: { key: 'instructor', organizationId: null },
    });

    const studentUserIds =
      studentRole === null
        ? []
        : (
            await this.prisma.userRole.findMany({
              where: { organizationId: orgId, roleId: studentRole.id },
              select: { userId: true },
            })
          ).map((r) => r.userId);

    const instructorUserIds =
      instructorRole === null
        ? []
        : (
            await this.prisma.userRole.findMany({
              where: { organizationId: orgId, roleId: instructorRole.id },
              select: { userId: true },
            })
          ).map((r) => r.userId);

    const [
      courses,
      publishedCourses,
      activeEnrollments,
      completedEnrollments,
      pendingReviews,
      certificatesIssued,
      enrollmentsForTrend,
      progressRows,
      recentEnrollments,
    ] = await Promise.all([
      this.prisma.course.count({ where: { organizationId: orgId } }),
      this.prisma.course.count({
        where: { organizationId: orgId, status: 'published' },
      }),
      this.prisma.enrollment.count({
        where: { organizationId: orgId, status: 'active' },
      }),
      this.prisma.enrollment.count({
        where: { organizationId: orgId, status: 'completed' },
      }),
      this.prisma.assignmentSubmission.count({
        where: {
          status: 'submitted',
          assignment: { organizationId: orgId },
        },
      }),
      this.prisma.certificate.count({
        where: { organizationId: orgId, status: 'issued' },
      }),
      this.prisma.enrollment.findMany({
        where: {
          organizationId: orgId,
          enrolledAt: {
            gte: new Date(new Date().setMonth(new Date().getMonth() - 5, 1)),
          },
        },
        select: { enrolledAt: true },
      }),
      this.prisma.courseProgress.findMany({
        where: { enrollment: { organizationId: orgId } },
        select: { percent: true },
      }),
      this.prisma.enrollment.findMany({
        where: { organizationId: orgId },
        orderBy: { enrolledAt: 'desc' },
        take: 6,
        include: {
          student: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
          course: { select: { id: true, title: true } },
        },
      }),
    ]);

    const totalEnrollmentCount = activeEnrollments + completedEnrollments;
    const completionRate =
      progressRows.length === 0
        ? 0
        : Math.round(
            progressRows.reduce((sum, row) => sum + row.percent, 0) / progressRows.length,
          );

    const enrollmentTrend = buildMonthlyTrend(enrollmentsForTrend.map((e) => e.enrolledAt));

    const popularCourses = await this.prisma.course.findMany({
      where: { organizationId: orgId },
      orderBy: { enrollments: { _count: 'desc' } },
      take: 5,
      select: {
        id: true,
        title: true,
        status: true,
        _count: { select: { enrollments: true } },
      },
    });

    return {
      metrics: {
        students: studentUserIds.length,
        instructors: instructorUserIds.length,
        courses,
        publishedCourses,
        activeEnrollments,
        completedEnrollments,
        completionRate,
        pendingAssignmentReviews: pendingReviews,
        certificatesIssued,
      },
      enrollmentTrend,
      popularCourses: popularCourses.map((c) => ({
        id: c.id,
        title: c.title,
        status: c.status,
        enrollmentCount: c._count.enrollments,
      })),
      recentEnrollments: recentEnrollments.map((e) => ({
        id: e.id,
        enrolledAt: e.enrolledAt,
        status: e.status,
        student: e.student,
        course: e.course,
      })),
    };
  }
}

function buildMonthlyTrend(dates: Date[]) {
  const buckets = new Map<string, number>();
  const now = new Date();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    buckets.set(key, 0);
  }
  for (const date of dates) {
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    if (buckets.has(key)) {
      buckets.set(key, (buckets.get(key) ?? 0) + 1);
    }
  }
  return [...buckets.entries()].map(([month, count]) => ({ month, count }));
}