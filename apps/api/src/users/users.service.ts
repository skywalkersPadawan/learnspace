import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { JwtPayload } from '../auth/auth.types';
import { paginationSkipTake } from '../common/dto/pagination.dto';
import { resolveOrganizationId } from '../common/org.util';
import { PrismaService } from '../prisma/prisma.service';
import { ListUsersQueryDto } from './dto/list-users-query.dto';

const personSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  status: true,
  avatarFileId: true,
  createdAt: true,
  userRoles: {
    include: { role: { select: { key: true, name: true } } },
  },
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async listPeople(user: JwtPayload, query: ListUsersQueryDto, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const { skip, take } = paginationSkipTake(query.page, query.pageSize);

    const roleFilter = query.role
      ? await this.prisma.role.findFirst({
          where: { key: query.role, organizationId: null },
        })
      : null;

    const where: Prisma.UserWhereInput = {
      organizationId: orgId,
    };

    if (roleFilter) {
      where.userRoles = { some: { organizationId: orgId, roleId: roleFilter.id } };
    }

    if (query.search) {
      where.OR = [
        { email: { contains: query.search, mode: 'insensitive' } },
        { firstName: { contains: query.search, mode: 'insensitive' } },
        { lastName: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take,
        orderBy: { lastName: 'asc' },
        select: personSelect,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: items.map((item) => this.toPersonSummary(item)),
      page: query.page ?? 1,
      pageSize: take,
      total,
      totalPages: Math.max(1, Math.ceil(total / take)),
    };
  }

  async getPersonProfile(user: JwtPayload, userId: string, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const person = await this.prisma.user.findFirst({
      where: { id: userId, organizationId: orgId },
      select: personSelect,
    });
    if (!person) {
      throw new NotFoundException('User not found');
    }

    const roles = person.userRoles.map((ur) => ur.role.key);
    const isStudent = roles.includes('student');
    const isInstructor = roles.includes('instructor');

    const [enrollments, instructedCourses] = await Promise.all([
      isStudent
        ? this.prisma.enrollment.findMany({
            where: { studentId: userId, organizationId: orgId },
            orderBy: { enrolledAt: 'desc' },
            include: {
              course: { select: { id: true, title: true, status: true } },
              courseProgress: {
                select: { percent: true, lessonsCompleted: true, lessonsTotal: true },
              },
            },
          })
        : Promise.resolve([]),
      isInstructor
        ? this.prisma.course.findMany({
            where: { instructorId: userId, organizationId: orgId },
            orderBy: { updatedAt: 'desc' },
            select: {
              id: true,
              title: true,
              status: true,
              _count: { select: { enrollments: true } },
            },
          })
        : Promise.resolve([]),
    ]);

    return {
      ...this.toPersonSummary(person),
      enrollments: enrollments.map((e) => ({
        id: e.id,
        status: e.status,
        enrolledAt: e.enrolledAt,
        completedAt: e.completedAt,
        course: e.course,
        progress: e.courseProgress,
      })),
      instructedCourses: instructedCourses.map((c) => ({
        id: c.id,
        title: c.title,
        status: c.status,
        enrollmentCount: c._count.enrollments,
      })),
    };
  }

  private toPersonSummary(person: Prisma.UserGetPayload<{ select: typeof personSelect }>) {
    const roles = person.userRoles.map((ur) => ({
      key: ur.role.key,
      name: ur.role.name,
    }));
    return {
      id: person.id,
      email: person.email,
      firstName: person.firstName,
      lastName: person.lastName,
      phone: person.phone,
      status: person.status,
      avatarFileId: person.avatarFileId,
      createdAt: person.createdAt,
      roles,
    };
  }
}
