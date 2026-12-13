import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CourseStatus, Prisma } from '@prisma/client';
import { JwtPayload } from '../auth/auth.types';
import { paginationSkipTake } from '../common/dto/pagination.dto';
import { resolveOrganizationId } from '../common/org.util';
import { uniqueSlug } from '../common/slug.util';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { CreateCourseDto } from './dto/create-course.dto';
import { CreateLessonDto } from './dto/lesson.dto';
import { ListCoursesQueryDto } from './dto/list-courses-query.dto';
import { CreateSectionDto, ReorderLessonsDto, ReorderSectionsDto } from './dto/section.dto';
import { UpdateCourseDto } from './dto/update-course.dto';
import { UpdateLessonDto } from './dto/lesson.dto';
import { UpdateSectionDto } from './dto/section.dto';

const courseListSelect = {
  id: true,
  title: true,
  slug: true,
  status: true,
  difficulty: true,
  durationMinutes: true,
  enrollmentOpen: true,
  updatedAt: true,
  thumbnailFileId: true,
  category: { select: { id: true, name: true, slug: true } },
  instructor: {
    select: { id: true, firstName: true, lastName: true, email: true },
  },
  _count: { select: { enrollments: true, lessons: true } },
} satisfies Prisma.CourseSelect;

const catalogLessonSelect = {
  id: true,
  title: true,
  description: true,
  type: true,
  visibility: true,
  position: true,
} satisfies Prisma.LessonSelect;

@Injectable()
export class CoursesService {
  constructor(private readonly prisma: PrismaService) {}

  private canManageCourses(user: JwtPayload) {
    return user.permissions.includes('courses.manage');
  }

  async listCategories(user: JwtPayload, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    return this.prisma.courseCategory.findMany({
      where: { organizationId: orgId },
      orderBy: { name: 'asc' },
    });
  }

  async createCategory(user: JwtPayload, dto: CreateCategoryDto, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const slug = await uniqueSlug(dto.name, async (candidate) =>
      Boolean(
        await this.prisma.courseCategory.findFirst({
          where: { organizationId: orgId, slug: candidate },
        }),
      ),
    );
    return this.prisma.courseCategory.create({
      data: { organizationId: orgId, name: dto.name, slug },
    });
  }

  async listCourses(user: JwtPayload, query: ListCoursesQueryDto, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const { skip, take } = paginationSkipTake(query.page, query.pageSize);

    const where: Prisma.CourseWhereInput = { organizationId: orgId };
    if (this.canManageCourses(user)) {
      if (query.status) {
        where.status = query.status;
      }
    } else {
      where.status = CourseStatus.published;
    }
    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }
    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.mine) {
      where.instructorId = user.sub;
    }

    const sortBy = query.sortBy ?? 'updatedAt';
    const sortDir = query.sortDir ?? 'desc';

    const [items, total] = await Promise.all([
      this.prisma.course.findMany({
        where,
        skip,
        take,
        orderBy: { [sortBy]: sortDir },
        select: courseListSelect,
      }),
      this.prisma.course.count({ where }),
    ]);

    return {
      items,
      page: query.page ?? 1,
      pageSize: take,
      total,
      totalPages: Math.max(1, Math.ceil(total / take)),
    };
  }

  async createCourse(user: JwtPayload, dto: CreateCourseDto, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    await this.assertInstructorInOrg(orgId, dto.instructorId);
    if (dto.categoryId) {
      await this.assertCategoryInOrg(orgId, dto.categoryId);
    }

    const slug = await uniqueSlug(dto.title, async (candidate) =>
      Boolean(
        await this.prisma.course.findFirst({
          where: { organizationId: orgId, slug: candidate },
        }),
      ),
    );

    return this.prisma.course.create({
      data: {
        organizationId: orgId,
        title: dto.title,
        slug,
        description: dto.description,
        categoryId: dto.categoryId,
        instructorId: dto.instructorId,
        difficulty: dto.difficulty,
        durationMinutes: dto.durationMinutes,
        objectives: dto.objectives,
        prerequisites: dto.prerequisites,
        status: dto.status ?? CourseStatus.draft,
        enrollmentOpen: dto.enrollmentOpen ?? false,
        thumbnailFileId: dto.thumbnailFileId,
      },
      select: courseListSelect,
    });
  }

  async getCourse(user: JwtPayload, courseId: string, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const canManage = this.canManageCourses(user);
    const course = await this.prisma.course.findFirst({
      where: {
        id: courseId,
        organizationId: orgId,
        ...(canManage ? {} : { status: CourseStatus.published }),
      },
      include: {
        category: true,
        instructor: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        sections: {
          orderBy: { position: 'asc' },
          include: {
            lessons: canManage
              ? { orderBy: { position: 'asc' } }
              : { orderBy: { position: 'asc' }, select: catalogLessonSelect },
          },
        },
      },
    });
    if (!course) {
      throw new NotFoundException('Course not found');
    }
    return course;
  }

  async updateCourse(
    user: JwtPayload,
    courseId: string,
    dto: UpdateCourseDto,
    organizationId?: string,
  ) {
    const orgId = resolveOrganizationId(user, organizationId);
    const existing = await this.prisma.course.findFirst({
      where: { id: courseId, organizationId: orgId },
    });
    if (!existing) {
      throw new NotFoundException('Course not found');
    }
    if (dto.instructorId) {
      await this.assertInstructorInOrg(orgId, dto.instructorId);
    }
    if (dto.categoryId) {
      await this.assertCategoryInOrg(orgId, dto.categoryId);
    }

    let slug = existing.slug;
    if (dto.title && dto.title !== existing.title) {
      slug = await uniqueSlug(dto.title, async (candidate) =>
        Boolean(
          await this.prisma.course.findFirst({
            where: {
              organizationId: orgId,
              slug: candidate,
              NOT: { id: courseId },
            },
          }),
        ),
      );
    }

    return this.prisma.course.update({
      where: { id: courseId },
      data: {
        ...dto,
        slug,
        thumbnailFileId: dto.thumbnailFileId,
      },
      select: courseListSelect,
    });
  }

  async createSection(
    user: JwtPayload,
    courseId: string,
    dto: CreateSectionDto,
    organizationId?: string,
  ) {
    const orgId = resolveOrganizationId(user, organizationId);
    await this.assertCourseInOrg(orgId, courseId);
    const max = await this.prisma.courseSection.aggregate({
      where: { courseId },
      _max: { position: true },
    });
    const position = (max._max.position ?? -1) + 1;
    return this.prisma.courseSection.create({
      data: { courseId, title: dto.title, position },
    });
  }

  async updateSection(
    user: JwtPayload,
    sectionId: string,
    dto: UpdateSectionDto,
    organizationId?: string,
  ) {
    const orgId = resolveOrganizationId(user, organizationId);
    const section = await this.getSectionForOrg(orgId, sectionId);
    return this.prisma.courseSection.update({
      where: { id: section.id },
      data: dto,
    });
  }

  async deleteSection(user: JwtPayload, sectionId: string, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const section = await this.getSectionForOrg(orgId, sectionId);
    await this.prisma.courseSection.delete({ where: { id: section.id } });
    await this.reindexSections(section.courseId);
    return { deleted: true };
  }

  async reorderSections(
    user: JwtPayload,
    courseId: string,
    dto: ReorderSectionsDto,
    organizationId?: string,
  ) {
    const orgId = resolveOrganizationId(user, organizationId);
    await this.assertCourseInOrg(orgId, courseId);
    const sections = await this.prisma.courseSection.findMany({
      where: { courseId },
      select: { id: true },
    });
    if (dto.sectionIds.length !== sections.length) {
      throw new BadRequestException('Section list must include every section');
    }
    const sectionIdSet = new Set(sections.map((s) => s.id));
    for (const id of dto.sectionIds) {
      if (!sectionIdSet.has(id)) {
        throw new BadRequestException('Invalid section id in reorder payload');
      }
    }
    await this.prisma.$transaction(
      dto.sectionIds.map((id, index) =>
        this.prisma.courseSection.update({
          where: { id },
          data: { position: index },
        }),
      ),
    );
    return this.getCourse(user, courseId, organizationId);
  }

  async createLesson(
    user: JwtPayload,
    sectionId: string,
    dto: CreateLessonDto,
    organizationId?: string,
  ) {
    const orgId = resolveOrganizationId(user, organizationId);
    const section = await this.getSectionForOrg(orgId, sectionId);
    const max = await this.prisma.lesson.aggregate({
      where: { sectionId },
      _max: { position: true },
    });
    const position = (max._max.position ?? -1) + 1;
    return this.prisma.lesson.create({
      data: {
        sectionId,
        courseId: section.courseId,
        title: dto.title,
        description: dto.description,
        type: dto.type,
        body: dto.body,
        videoFileId: dto.videoFileId,
        documentFileId: dto.documentFileId,
        externalUrl: dto.externalUrl,
        visibility: dto.visibility ?? 'visible',
        position,
      },
    });
  }

  async updateLesson(
    user: JwtPayload,
    lessonId: string,
    dto: UpdateLessonDto,
    organizationId?: string,
  ) {
    const orgId = resolveOrganizationId(user, organizationId);
    const lesson = await this.getLessonForOrg(orgId, lessonId);
    return this.prisma.lesson.update({
      where: { id: lesson.id },
      data: dto,
    });
  }

  async deleteLesson(user: JwtPayload, lessonId: string, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const lesson = await this.getLessonForOrg(orgId, lessonId);
    await this.prisma.lesson.delete({ where: { id: lesson.id } });
    await this.reindexLessons(lesson.sectionId);
    return { deleted: true };
  }

  async reorderLessons(
    user: JwtPayload,
    courseId: string,
    dto: ReorderLessonsDto,
    organizationId?: string,
  ) {
    const orgId = resolveOrganizationId(user, organizationId);
    await this.assertCourseInOrg(orgId, courseId);
    const lessons = await this.prisma.lesson.findMany({
      where: { courseId },
      select: { id: true },
    });
    if (dto.lessons.length !== lessons.length) {
      throw new BadRequestException('Lesson list must include every lesson');
    }
    const lessonIdSet = new Set(lessons.map((l) => l.id));
    for (const item of dto.lessons) {
      if (!lessonIdSet.has(item.id)) {
        throw new BadRequestException('Invalid lesson id in reorder payload');
      }
    }
    await this.prisma.$transaction(
      dto.lessons.map((item) =>
        this.prisma.lesson.update({
          where: { id: item.id },
          data: { sectionId: item.sectionId, position: item.position },
        }),
      ),
    );
    return this.getCourse(user, courseId, organizationId);
  }

  private async assertCourseInOrg(orgId: string, courseId: string) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, organizationId: orgId },
    });
    if (!course) {
      throw new NotFoundException('Course not found');
    }
    return course;
  }

  private async assertCategoryInOrg(orgId: string, categoryId: string) {
    const category = await this.prisma.courseCategory.findFirst({
      where: { id: categoryId, organizationId: orgId },
    });
    if (!category) {
      throw new BadRequestException('Category not found in this organization');
    }
  }

  private async assertInstructorInOrg(orgId: string, instructorId: string) {
    const instructorRole = await this.prisma.role.findFirst({
      where: { key: 'instructor', organizationId: null },
    });
    if (!instructorRole) {
      throw new BadRequestException('Instructor role is not configured');
    }
    const membership = await this.prisma.userRole.findFirst({
      where: {
        organizationId: orgId,
        userId: instructorId,
        roleId: instructorRole.id,
      },
    });
    if (!membership) {
      throw new BadRequestException('Instructor is not part of this organization');
    }
  }

  private async getSectionForOrg(orgId: string, sectionId: string) {
    const section = await this.prisma.courseSection.findFirst({
      where: { id: sectionId, course: { organizationId: orgId } },
    });
    if (!section) {
      throw new NotFoundException('Section not found');
    }
    return section;
  }

  private async getLessonForOrg(orgId: string, lessonId: string) {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, course: { organizationId: orgId } },
    });
    if (!lesson) {
      throw new NotFoundException('Lesson not found');
    }
    return lesson;
  }

  private async reindexSections(courseId: string) {
    const sections = await this.prisma.courseSection.findMany({
      where: { courseId },
      orderBy: { position: 'asc' },
    });
    await this.prisma.$transaction(
      sections.map((section, index) =>
        this.prisma.courseSection.update({
          where: { id: section.id },
          data: { position: index },
        }),
      ),
    );
  }

  private async reindexLessons(sectionId: string) {
    const lessons = await this.prisma.lesson.findMany({
      where: { sectionId },
      orderBy: { position: 'asc' },
    });
    await this.prisma.$transaction(
      lessons.map((lesson, index) =>
        this.prisma.lesson.update({
          where: { id: lesson.id },
          data: { position: index },
        }),
      ),
    );
  }
}
