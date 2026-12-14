import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { JwtPayload } from '../auth/auth.types';
import { paginationSkipTake } from '../common/dto/pagination.dto';
import { resolveOrganizationId } from '../common/org.util';
import { PrismaService } from '../prisma/prisma.service';
import { QueuesService } from '../queues/queues.service';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';

@Injectable()
export class AnnouncementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: QueuesService,
  ) {}

  async list(user: JwtPayload, organizationId?: string, page = 1, pageSize = 20) {
    const orgId = resolveOrganizationId(user, organizationId);
    const { skip, take } = paginationSkipTake(page, pageSize);
    const where = { organizationId: orgId };

    const [items, total] = await Promise.all([
      this.prisma.announcement.findMany({
        where,
        skip,
        take,
        orderBy: { publishAt: 'desc' },
        include: {
          author: { select: { id: true, firstName: true, lastName: true } },
          course: { select: { id: true, title: true } },
        },
      }),
      this.prisma.announcement.count({ where }),
    ]);

    return { items, page, pageSize: take, total, totalPages: Math.max(1, Math.ceil(total / take)) };
  }

  async getOne(user: JwtPayload, announcementId: string, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const announcement = await this.prisma.announcement.findFirst({
      where: { id: announcementId, organizationId: orgId },
      include: {
        author: { select: { id: true, firstName: true, lastName: true } },
        course: { select: { id: true, title: true } },
      },
    });
    if (!announcement) {
      throw new NotFoundException('Announcement not found');
    }
    return announcement;
  }

  async create(user: JwtPayload, dto: CreateAnnouncementDto, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    if (dto.audience === 'course_students' && !dto.courseId) {
      throw new BadRequestException('courseId is required for course announcements');
    }
    if (dto.courseId) {
      const course = await this.prisma.course.findFirst({
        where: { id: dto.courseId, organizationId: orgId },
      });
      if (!course) {
        throw new BadRequestException('Course not found');
      }
    }

    const publishAt = dto.publishAt ? new Date(dto.publishAt) : new Date();
    const status = publishAt.getTime() > Date.now() ? 'scheduled' : 'published';

    const announcement = await this.prisma.announcement.create({
      data: {
        organizationId: orgId,
        courseId: dto.courseId ?? null,
        authorId: user.sub,
        title: dto.title,
        body: dto.body,
        audience: dto.audience,
        publishAt,
        status,
      },
    });

    if (status === 'scheduled') {
      const delayMs = Math.max(0, publishAt.getTime() - Date.now());
      await this.queues.enqueueAnnouncementPublish({ announcementId: announcement.id }, delayMs);
    } else {
      await this.queues.enqueueNotificationFanout({ announcementId: announcement.id });
    }

    return announcement;
  }

  async listForStudent(user: JwtPayload, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const now = new Date();

    const enrolledCourseIds = (
      await this.prisma.enrollment.findMany({
        where: {
          organizationId: orgId,
          studentId: user.sub,
          accessGranted: true,
        },
        select: { courseId: true },
      })
    ).map((e) => e.courseId);

    return this.prisma.announcement.findMany({
      where: {
        organizationId: orgId,
        status: 'published',
        publishAt: { lte: now },
        OR: [
          { audience: 'organization' },
          { audience: 'course_students', courseId: { in: enrolledCourseIds } },
        ],
      },
      orderBy: { publishAt: 'desc' },
      take: 50,
      include: { course: { select: { id: true, title: true } } },
    });
  }
}
