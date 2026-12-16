import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CertificateStatus, EnrollmentStatus, Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { JwtPayload } from '../auth/auth.types';
import { AuditService } from '../audit/audit.service';
import { paginationSkipTake } from '../common/dto/pagination.dto';
import { resolveOrganizationId } from '../common/org.util';
import { PrismaService } from '../prisma/prisma.service';
import { QueuesService } from '../queues/queues.service';
import { UpsertCertificateTemplateDto } from './dto/upsert-template.dto';

function buildCertificateNumber() {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  return `LS-${stamp}-${suffix}`;
}

function buildPublicToken() {
  return randomBytes(24).toString('base64url');
}

@Injectable()
export class CertificatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: QueuesService,
    private readonly audit: AuditService,
  ) {}

  async listTemplates(user: JwtPayload, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    return this.prisma.certificateTemplate.findMany({
      where: { organizationId: orgId },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
  }

  async createTemplate(
    user: JwtPayload,
    dto: UpsertCertificateTemplateDto,
    organizationId?: string,
  ) {
    const orgId = resolveOrganizationId(user, organizationId);

    return this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.certificateTemplate.updateMany({
          where: { organizationId: orgId, isDefault: true },
          data: { isDefault: false },
        });
      }
      return tx.certificateTemplate.create({
        data: {
          organizationId: orgId,
          name: dto.name,
          layout: dto.layout as Prisma.InputJsonValue,
          isDefault: dto.isDefault ?? false,
        },
      });
    });
  }

  async listIssued(user: JwtPayload, organizationId?: string, page = 1, pageSize = 20) {
    const orgId = resolveOrganizationId(user, organizationId);
    const { skip, take } = paginationSkipTake(page, pageSize);

    const where = { organizationId: orgId };
    const [items, total] = await Promise.all([
      this.prisma.certificate.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          course: { select: { id: true, title: true } },
          enrollment: {
            select: {
              student: { select: { id: true, firstName: true, lastName: true, email: true } },
            },
          },
        },
      }),
      this.prisma.certificate.count({ where }),
    ]);

    return { items, page, pageSize: take, total, totalPages: Math.max(1, Math.ceil(total / take)) };
  }

  async listForStudent(user: JwtPayload, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    return this.prisma.certificate.findMany({
      where: { organizationId: orgId, studentId: user.sub },
      orderBy: { createdAt: 'desc' },
      include: {
        course: { select: { id: true, title: true, slug: true } },
      },
    });
  }

  async getStudentCertificate(user: JwtPayload, certificateId: string, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const certificate = await this.prisma.certificate.findFirst({
      where: {
        id: certificateId,
        organizationId: orgId,
        studentId: user.sub,
      },
      include: { course: { select: { title: true } } },
    });
    if (!certificate) {
      throw new NotFoundException('Certificate not found');
    }
    return certificate;
  }

  async queueForCompletedEnrollment(enrollmentId: string) {
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { id: enrollmentId },
      include: {
        course: { select: { organizationId: true, title: true } },
        courseProgress: true,
      },
    });
    if (!enrollment || enrollment.status !== EnrollmentStatus.completed) {
      return null;
    }

    const existing = await this.prisma.certificate.findUnique({
      where: { enrollmentId },
    });
    if (existing) {
      if (existing.status === CertificateStatus.failed) {
        await this.prisma.certificate.update({
          where: { id: existing.id },
          data: { status: CertificateStatus.queued },
        });
        await this.queues.enqueueCertificatePdf({ certificateId: existing.id });
      }
      return existing;
    }

    const template = await this.prisma.certificateTemplate.findFirst({
      where: { organizationId: enrollment.organizationId, isDefault: true },
      orderBy: { createdAt: 'asc' },
    });
    if (!template) {
      return null;
    }

    const certificate = await this.prisma.certificate.create({
      data: {
        organizationId: enrollment.organizationId,
        templateId: template.id,
        enrollmentId: enrollment.id,
        studentId: enrollment.studentId,
        courseId: enrollment.courseId,
        certificateNumber: buildCertificateNumber(),
        publicToken: buildPublicToken(),
        status: CertificateStatus.queued,
      },
    });

    await this.queues.enqueueCertificatePdf({ certificateId: certificate.id });
    await this.audit.log({
      organizationId: enrollment.organizationId,
      actorId: null,
      action: 'certificate.queued',
      entityType: 'certificate',
      entityId: certificate.id,
      metadata: { enrollmentId, courseId: enrollment.courseId },
    });

    return certificate;
  }

  async retryStudentCertificate(user: JwtPayload, certificateId: string, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const certificate = await this.prisma.certificate.findFirst({
      where: { id: certificateId, organizationId: orgId, studentId: user.sub },
    });
    if (!certificate) {
      throw new NotFoundException('Certificate not found');
    }
    if (certificate.status === CertificateStatus.issued) {
      throw new ConflictException('Certificate is already issued');
    }
    if (certificate.status === CertificateStatus.queued) {
      return { ok: true, status: certificate.status };
    }

    await this.prisma.certificate.update({
      where: { id: certificateId },
      data: { status: CertificateStatus.queued },
    });
    await this.queues.enqueueCertificatePdf({ certificateId });
    return { ok: true, status: CertificateStatus.queued };
  }

  async retryCertificate(user: JwtPayload, certificateId: string, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const certificate = await this.prisma.certificate.findFirst({
      where: { id: certificateId, organizationId: orgId },
    });
    if (!certificate) {
      throw new NotFoundException('Certificate not found');
    }
    if (certificate.status === CertificateStatus.issued) {
      throw new ConflictException('Certificate is already issued');
    }

    await this.prisma.certificate.update({
      where: { id: certificateId },
      data: { status: CertificateStatus.queued },
    });
    await this.queues.enqueueCertificatePdf({ certificateId });
    return { ok: true };
  }

  async getPublicVerification(publicToken: string) {
    const certificate = await this.prisma.certificate.findFirst({
      where: { publicToken, status: CertificateStatus.issued },
      include: {
        course: { select: { title: true } },
        organization: { select: { name: true } },
        enrollment: {
          select: {
            student: { select: { firstName: true, lastName: true } },
          },
        },
      },
    });
    if (!certificate) {
      throw new NotFoundException('Certificate not found');
    }

    const student = certificate.enrollment.student;
    return {
      certificateNumber: certificate.certificateNumber,
      courseName: certificate.course.title,
      organizationName: certificate.organization.name,
      learnerName: `${student.firstName} ${student.lastName}`.trim(),
      issuedAt: certificate.issuedAt,
    };
  }
}
