import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CourseStatus, EnrollmentSource, EnrollmentStatus, Prisma } from '@prisma/client';
import { JwtPayload } from '../auth/auth.types';
import { paginationSkipTake } from '../common/dto/pagination.dto';
import { resolveOrganizationId } from '../common/org.util';
import { createEnrollmentShell, findBlockingEnrollment } from '../learning/progress.util';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';
import { ListEnrollmentsQueryDto } from './dto/list-enrollments-query.dto';
import { UpdateEnrollmentDto } from './dto/update-enrollment.dto';

const enrollmentSelect = {
  id: true,
  status: true,
  source: true,
  enrolledAt: true,
  completedAt: true,
  accessGranted: true,
  course: {
    select: {
      id: true,
      title: true,
      slug: true,
      status: true,
      difficulty: true,
      durationMinutes: true,
    },
  },
  student: {
    select: { id: true, firstName: true, lastName: true, email: true },
  },
  courseProgress: {
    select: {
      percent: true,
      lessonsCompleted: true,
      lessonsTotal: true,
      completedAt: true,
    },
  },
} satisfies Prisma.EnrollmentSelect;

@Injectable()
export class EnrollmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(user: JwtPayload, query: ListEnrollmentsQueryDto, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const { skip, take } = paginationSkipTake(query.page, query.pageSize);

    const where: Prisma.EnrollmentWhereInput = { organizationId: orgId };
    if (query.courseId) where.courseId = query.courseId;
    if (query.studentId) where.studentId = query.studentId;
    if (query.status) where.status = query.status;

    const [items, total] = await Promise.all([
      this.prisma.enrollment.findMany({
        where,
        skip,
        take,
        orderBy: { enrolledAt: 'desc' },
        select: enrollmentSelect,
      }),
      this.prisma.enrollment.count({ where }),
    ]);

    return {
      items,
      page: query.page ?? 1,
      pageSize: take,
      total,
      totalPages: Math.max(1, Math.ceil(total / take)),
    };
  }

  async getOne(user: JwtPayload, enrollmentId: string, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const enrollment = await this.prisma.enrollment.findFirst({
      where: { id: enrollmentId, organizationId: orgId },
      select: {
        ...enrollmentSelect,
        lessonProgress: {
          orderBy: { updatedAt: 'desc' },
          select: {
            lessonId: true,
            completed: true,
            progressPercent: true,
            updatedAt: true,
            lesson: { select: { title: true } },
          },
        },
      },
    });
    if (!enrollment) {
      throw new NotFoundException('Enrollment not found');
    }
    return enrollment;
  }

  async createManual(user: JwtPayload, dto: CreateEnrollmentDto, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const course = await this.prisma.course.findFirst({
      where: { id: dto.courseId, organizationId: orgId },
    });
    if (!course) {
      throw new NotFoundException('Course not found');
    }
    if (course.status !== CourseStatus.published) {
      throw new BadRequestException('Only published courses can accept enrollments');
    }

    const student = await this.prisma.user.findFirst({
      where: { id: dto.studentId, organizationId: orgId },
    });
    if (!student) {
      throw new NotFoundException('Student not found in this organization');
    }

    return this.prisma
      .$transaction(async (tx) => {
        const existing = await findBlockingEnrollment(tx, dto.courseId, dto.studentId);
        if (existing) {
          throw new ConflictException('Student already has an active or completed enrollment');
        }
        const created = await createEnrollmentShell(tx, {
          organizationId: orgId,
          courseId: dto.courseId,
          studentId: dto.studentId,
          source: EnrollmentSource.manual,
        });
        return created;
      })
      .then(async (created) => {
        await this.audit.log({
          organizationId: orgId,
          actorId: user.sub,
          action: 'enrollment.created',
          entityType: 'enrollment',
          entityId: created.id,
          metadata: { courseId: dto.courseId, studentId: dto.studentId },
        });
        return created;
      });
  }

  async update(
    user: JwtPayload,
    enrollmentId: string,
    dto: UpdateEnrollmentDto,
    organizationId?: string,
  ) {
    const orgId = resolveOrganizationId(user, organizationId);
    const enrollment = await this.prisma.enrollment.findFirst({
      where: { id: enrollmentId, organizationId: orgId },
    });
    if (!enrollment) {
      throw new NotFoundException('Enrollment not found');
    }

    if (dto.status === EnrollmentStatus.completed) {
      throw new BadRequestException('Completion is set automatically from lesson progress');
    }

    if (dto.status === EnrollmentStatus.withdrawn) {
      return this.prisma.enrollment.update({
        where: { id: enrollmentId },
        data: {
          status: EnrollmentStatus.withdrawn,
          accessGranted: false,
        },
        select: enrollmentSelect,
      });
    }

    if (
      dto.status === EnrollmentStatus.active &&
      enrollment.status === EnrollmentStatus.withdrawn
    ) {
      const blocker = await findBlockingEnrollment(
        this.prisma,
        enrollment.courseId,
        enrollment.studentId,
      );
      if (blocker && blocker.id !== enrollmentId) {
        throw new ConflictException('Student already has an active or completed enrollment');
      }
    }

    const updated = await this.prisma.enrollment.update({
      where: { id: enrollmentId },
      data: {
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.accessGranted !== undefined ? { accessGranted: dto.accessGranted } : {}),
      },
      select: enrollmentSelect,
    });

    await this.audit.log({
      organizationId: orgId,
      actorId: user.sub,
      action: 'enrollment.updated',
      entityType: 'enrollment',
      entityId: enrollmentId,
      metadata: { status: dto.status, accessGranted: dto.accessGranted },
    });

    return updated;
  }

  async selfEnroll(user: JwtPayload, courseId: string, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, organizationId: orgId },
    });
    if (!course) {
      throw new NotFoundException('Course not found');
    }
    if (course.status !== CourseStatus.published) {
      throw new BadRequestException('This course is not published');
    }
    if (!course.enrollmentOpen) {
      throw new BadRequestException('Self-enrollment is closed for this course');
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await findBlockingEnrollment(tx, courseId, user.sub);
      if (existing) {
        throw new ConflictException('You are already enrolled in this course');
      }
      return createEnrollmentShell(tx, {
        organizationId: orgId,
        courseId,
        studentId: user.sub,
        source: EnrollmentSource.self,
      });
    });
  }
}
