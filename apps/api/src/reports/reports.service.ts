import { Injectable } from '@nestjs/common';
import { EnrollmentStatus, Prisma } from '@prisma/client';
import { JwtPayload } from '../auth/auth.types';
import { resolveOrganizationId } from '../common/org.util';
import { PrismaService } from '../prisma/prisma.service';
import { QueuesService } from '../queues/queues.service';
import { ExportReportDto } from './dto/export-report.dto';
import { ReportFiltersQueryDto } from './dto/report-filters-query.dto';

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: QueuesService,
  ) {}

  private dateRange(query: ReportFiltersQueryDto): { from?: Date; to?: Date } {
    return {
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
    };
  }

  async enrollmentSummary(user: JwtPayload, query: ReportFiltersQueryDto, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const { from, to } = this.dateRange(query);
    const where: Prisma.EnrollmentWhereInput = {
      organizationId: orgId,
      ...(query.courseId ? { courseId: query.courseId } : {}),
      ...(from || to
        ? {
            enrolledAt: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
    };

    const [total, active, completed] = await Promise.all([
      this.prisma.enrollment.count({ where }),
      this.prisma.enrollment.count({ where: { ...where, status: EnrollmentStatus.active } }),
      this.prisma.enrollment.count({ where: { ...where, status: EnrollmentStatus.completed } }),
    ]);

    return { total, active, completed };
  }

  async certificateSummary(
    user: JwtPayload,
    query: ReportFiltersQueryDto,
    organizationId?: string,
  ) {
    const orgId = resolveOrganizationId(user, organizationId);
    const { from, to } = this.dateRange(query);
    const where: Prisma.CertificateWhereInput = {
      organizationId: orgId,
      status: 'issued',
      ...(query.courseId ? { courseId: query.courseId } : {}),
      ...(from || to
        ? {
            issuedAt: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
    };

    const total = await this.prisma.certificate.count({ where });
    return { issued: total };
  }

  async queueExport(user: JwtPayload, query: ExportReportDto, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    await this.queues.enqueueReportExport({
      reportKey: query.reportKey,
      format: query.format,
      organizationId: orgId,
      requestedByUserId: user.sub,
      filters: {
        from: query.from,
        to: query.to,
        courseId: query.courseId,
        instructorId: query.instructorId,
      },
    });
    return {
      ok: true,
      message: 'Export queued. You will receive a notification when the file is ready.',
    };
  }
}
