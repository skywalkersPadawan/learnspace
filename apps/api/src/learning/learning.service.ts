import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CourseStatus, EnrollmentStatus, Prisma } from '@prisma/client';
import { JwtPayload } from '../auth/auth.types';
import { paginationSkipTake } from '../common/dto/pagination.dto';
import { resolveOrganizationId } from '../common/org.util';
import { EnrollmentsService } from '../enrollments/enrollments.service';
import { CertificatesService } from '../certificates/certificates.service';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateLessonProgressDto } from './dto/update-lesson-progress.dto';
import { recomputeCourseProgress } from './progress.util';

@Injectable()
export class LearningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly enrollmentsService: EnrollmentsService,
    private readonly certificatesService: CertificatesService,
  ) {}

  async getDashboard(user: JwtPayload, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const enrollments = await this.prisma.enrollment.findMany({
      where: {
        organizationId: orgId,
        studentId: user.sub,
        status: { in: [EnrollmentStatus.active, EnrollmentStatus.completed] },
        accessGranted: true,
      },
      orderBy: { enrolledAt: 'desc' },
      include: {
        course: {
          select: {
            id: true,
            title: true,
            slug: true,
            difficulty: true,
            durationMinutes: true,
            thumbnailFileId: true,
          },
        },
        courseProgress: true,
      },
    });

    const inProgress = enrollments.filter((e) => e.status === EnrollmentStatus.active);
    const continueCourse =
      inProgress.find(
        (e) => e.courseProgress && e.courseProgress.percent > 0 && e.courseProgress.percent < 100,
      ) ??
      inProgress[0] ??
      null;

    let continueLesson: { id: string; title: string } | null = null;
    if (continueCourse) {
      continueLesson = await this.findNextIncompleteLesson(
        continueCourse.id,
        continueCourse.courseId,
      );
    }

    return {
      enrolledCount: enrollments.length,
      inProgressCount: inProgress.length,
      completedCount: enrollments.filter((e) => e.status === EnrollmentStatus.completed).length,
      enrollments: enrollments.map((e) => ({
        id: e.id,
        status: e.status,
        enrolledAt: e.enrolledAt,
        course: e.course,
        progress: e.courseProgress,
      })),
      continueLearning: continueCourse
        ? {
            enrollmentId: continueCourse.id,
            course: continueCourse.course,
            progress: continueCourse.courseProgress,
            nextLesson: continueLesson,
          }
        : null,
    };
  }

  async browseCatalog(
    user: JwtPayload,
    query: { page?: number; pageSize?: number; search?: string },
    organizationId?: string,
  ) {
    const orgId = resolveOrganizationId(user, organizationId);
    const { skip, take } = paginationSkipTake(query.page, query.pageSize);

    const where: Prisma.CourseWhereInput = {
      organizationId: orgId,
      status: CourseStatus.published,
    };
    if (query.search?.trim()) {
      where.OR = [
        { title: { contains: query.search.trim(), mode: 'insensitive' } },
        { description: { contains: query.search.trim(), mode: 'insensitive' } },
      ];
    }

    const myEnrollments = await this.prisma.enrollment.findMany({
      where: {
        organizationId: orgId,
        studentId: user.sub,
        status: { in: [EnrollmentStatus.active, EnrollmentStatus.completed] },
      },
      select: { courseId: true, status: true, id: true },
    });
    const enrollmentByCourse = new Map(myEnrollments.map((e) => [e.courseId, e]));

    const [courses, total] = await Promise.all([
      this.prisma.course.findMany({
        where,
        skip,
        take,
        orderBy: { title: 'asc' },
        select: {
          id: true,
          title: true,
          slug: true,
          description: true,
          difficulty: true,
          durationMinutes: true,
          enrollmentOpen: true,
          thumbnailFileId: true,
          category: { select: { id: true, name: true } },
          instructor: { select: { firstName: true, lastName: true } },
          _count: { select: { lessons: true } },
        },
      }),
      this.prisma.course.count({ where }),
    ]);

    return {
      items: courses.map((course) => {
        const enrollment = enrollmentByCourse.get(course.id);
        return {
          ...course,
          enrollment: enrollment ? { id: enrollment.id, status: enrollment.status } : null,
        };
      }),
      page: query.page ?? 1,
      pageSize: take,
      total,
      totalPages: Math.max(1, Math.ceil(total / take)),
    };
  }

  async getCourseDetails(user: JwtPayload, courseId: string, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, organizationId: orgId, status: CourseStatus.published },
      select: {
        id: true,
        title: true,
        slug: true,
        description: true,
        difficulty: true,
        durationMinutes: true,
        objectives: true,
        prerequisites: true,
        enrollmentOpen: true,
        thumbnailFileId: true,
        category: { select: { id: true, name: true } },
        instructor: { select: { id: true, firstName: true, lastName: true } },
        sections: {
          orderBy: { position: 'asc' },
          select: {
            id: true,
            title: true,
            lessons: {
              where: { visibility: 'visible' },
              orderBy: { position: 'asc' },
              select: { id: true, title: true, type: true, description: true },
            },
          },
        },
        _count: { select: { lessons: true } },
      },
    });
    if (!course) {
      throw new NotFoundException('Course not found');
    }

    const enrollment = await this.prisma.enrollment.findFirst({
      where: {
        courseId,
        studentId: user.sub,
        status: { in: [EnrollmentStatus.active, EnrollmentStatus.completed] },
      },
      include: { courseProgress: true },
    });

    return {
      ...course,
      enrollment: enrollment
        ? {
            id: enrollment.id,
            status: enrollment.status,
            enrolledAt: enrollment.enrolledAt,
            progress: enrollment.courseProgress,
          }
        : null,
    };
  }

  selfEnroll(user: JwtPayload, courseId: string, organizationId?: string) {
    return this.enrollmentsService.selfEnroll(user, courseId, organizationId);
  }

  async listCourseAssessments(user: JwtPayload, courseId: string, organizationId?: string) {
    await this.requireActiveEnrollment(user, courseId, organizationId);
    const assessments = await this.prisma.assessment.findMany({
      where: { courseId, status: 'published' },
      orderBy: { title: 'asc' },
      select: {
        id: true,
        title: true,
        dueAt: true,
        maxAttempts: true,
        passingScorePercent: true,
      },
    });
    const attempts = await this.prisma.assessmentAttempt.findMany({
      where: { studentId: user.sub, assessmentId: { in: assessments.map((a) => a.id) } },
      select: {
        assessmentId: true,
        attemptNumber: true,
        status: true,
        scorePercent: true,
        passed: true,
      },
    });
    const attemptsByAssessment = new Map<string, typeof attempts>();
    for (const row of attempts) {
      const list = attemptsByAssessment.get(row.assessmentId) ?? [];
      list.push(row);
      attemptsByAssessment.set(row.assessmentId, list);
    }
    return assessments.map((a) => ({
      ...a,
      attempts: attemptsByAssessment.get(a.id) ?? [],
    }));
  }

  async listCourseAssignments(user: JwtPayload, courseId: string, organizationId?: string) {
    await this.requireActiveEnrollment(user, courseId, organizationId);
    const assignments = await this.prisma.assignment.findMany({
      where: { courseId, status: 'published' },
      orderBy: { title: 'asc' },
      select: {
        id: true,
        title: true,
        dueAt: true,
        maxSubmissions: true,
        allowResubmit: true,
      },
    });
    const submissions = await this.prisma.assignmentSubmission.findMany({
      where: { studentId: user.sub, assignmentId: { in: assignments.map((a) => a.id) } },
      select: {
        assignmentId: true,
        status: true,
        isLate: true,
        submittedAt: true,
        grade: { select: { score: true } },
      },
      orderBy: { submittedAt: 'desc' },
    });
    const subsByAssignment = new Map<string, (typeof submissions)[number][]>();
    for (const row of submissions) {
      const list = subsByAssignment.get(row.assignmentId) ?? [];
      list.push(row);
      subsByAssignment.set(row.assignmentId, list);
    }
    return assignments.map((a) => ({
      ...a,
      submissions: subsByAssignment.get(a.id) ?? [],
    }));
  }

  async getPlayerOutline(user: JwtPayload, courseId: string, organizationId?: string) {
    const enrollment = await this.requireActiveEnrollment(user, courseId, organizationId);
    const course = await this.prisma.course.findFirst({
      where: { id: courseId },
      select: {
        id: true,
        title: true,
        sections: {
          orderBy: { position: 'asc' },
          select: {
            id: true,
            title: true,
            lessons: {
              where: { visibility: 'visible' },
              orderBy: { position: 'asc' },
              select: {
                id: true,
                title: true,
                type: true,
                position: true,
              },
            },
          },
        },
      },
    });
    if (!course) {
      throw new NotFoundException('Course not found');
    }

    const progressRows = await this.prisma.lessonProgress.findMany({
      where: { enrollmentId: enrollment.id },
      select: { lessonId: true, completed: true, progressPercent: true },
    });
    const progressByLesson = new Map(progressRows.map((p) => [p.lessonId, p]));

    return {
      enrollmentId: enrollment.id,
      course,
      courseProgress: enrollment.courseProgress,
      sections: course.sections.map((section) => ({
        ...section,
        lessons: section.lessons.map((lesson) => ({
          ...lesson,
          progress: progressByLesson.get(lesson.id) ?? {
            completed: false,
            progressPercent: 0,
          },
        })),
      })),
    };
  }

  async getLesson(user: JwtPayload, lessonId: string, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, course: { organizationId: orgId } },
      include: {
        course: { select: { id: true, title: true } },
        resources: { orderBy: { position: 'asc' } },
      },
    });
    if (!lesson || lesson.visibility !== 'visible') {
      throw new NotFoundException('Lesson not found');
    }

    await this.requireActiveEnrollment(user, lesson.courseId, organizationId);

    const ordered = await this.prisma.lesson.findMany({
      where: { courseId: lesson.courseId, visibility: 'visible' },
      orderBy: [{ section: { position: 'asc' } }, { position: 'asc' }],
      select: { id: true, title: true },
    });
    const index = ordered.findIndex((l) => l.id === lessonId);
    const previous = index > 0 ? ordered[index - 1] : null;
    const next = index >= 0 && index < ordered.length - 1 ? ordered[index + 1] : null;

    const enrollment = await this.prisma.enrollment.findFirst({
      where: {
        courseId: lesson.courseId,
        studentId: user.sub,
        status: { in: [EnrollmentStatus.active, EnrollmentStatus.completed] },
        accessGranted: true,
      },
    });
    if (!enrollment) {
      throw new ForbiddenException('Enrollment required');
    }

    const progress = await this.prisma.lessonProgress.findUnique({
      where: {
        enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId },
      },
    });

    return {
      lesson: {
        id: lesson.id,
        courseId: lesson.courseId,
        title: lesson.title,
        description: lesson.description,
        type: lesson.type,
        body: lesson.body,
        videoFileId: lesson.videoFileId,
        documentFileId: lesson.documentFileId,
        externalUrl: lesson.externalUrl,
        resources: lesson.resources,
      },
      course: lesson.course,
      navigation: { previous, next },
      progress: progress ?? {
        completed: false,
        progressPercent: 0,
        lastPositionSeconds: null,
      },
    };
  }

  async updateLessonProgress(
    user: JwtPayload,
    lessonId: string,
    dto: UpdateLessonProgressDto,
    organizationId?: string,
  ) {
    const orgId = resolveOrganizationId(user, organizationId);
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, course: { organizationId: orgId }, visibility: 'visible' },
      select: { id: true, courseId: true },
    });
    if (!lesson) {
      throw new NotFoundException('Lesson not found');
    }

    const enrollment = await this.requireActiveEnrollment(user, lesson.courseId, organizationId);

    const completed = dto.completed ?? false;
    const progressPercent =
      dto.progressPercent !== undefined ? dto.progressPercent : completed ? 100 : undefined;

    const result = await this.prisma.$transaction(async (tx) => {
      const row = await tx.lessonProgress.upsert({
        where: {
          enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId },
        },
        create: {
          enrollmentId: enrollment.id,
          lessonId,
          studentId: user.sub,
          completed,
          progressPercent: progressPercent ?? (completed ? 100 : 0),
          lastPositionSeconds: dto.lastPositionSeconds,
          completedAt: completed ? new Date() : null,
        },
        update: {
          ...(dto.lastPositionSeconds !== undefined
            ? { lastPositionSeconds: dto.lastPositionSeconds }
            : {}),
          ...(dto.completed !== undefined
            ? {
                completed,
                progressPercent: completed ? 100 : (progressPercent ?? undefined),
                completedAt: completed ? new Date() : null,
              }
            : progressPercent !== undefined
              ? { progressPercent }
              : {}),
        },
      });

      const courseProgress = await recomputeCourseProgress(tx, enrollment.id, lesson.courseId);
      return { lessonProgress: row, courseProgress, enrollmentId: enrollment.id };
    });

    if (result.courseProgress.completed) {
      await this.certificatesService.queueForCompletedEnrollment(result.enrollmentId);
    }

    return {
      lessonProgress: result.lessonProgress,
      courseProgress: result.courseProgress,
    };
  }

  private async requireActiveEnrollment(
    user: JwtPayload,
    courseId: string,
    organizationId?: string,
  ) {
    const orgId = resolveOrganizationId(user, organizationId);
    const enrollment = await this.prisma.enrollment.findFirst({
      where: {
        organizationId: orgId,
        courseId,
        studentId: user.sub,
        status: { in: [EnrollmentStatus.active, EnrollmentStatus.completed] },
        accessGranted: true,
      },
      include: { courseProgress: true },
    });
    if (!enrollment) {
      throw new ForbiddenException('You must be enrolled to access this course');
    }
    return enrollment;
  }

  private async findNextIncompleteLesson(enrollmentId: string, courseId: string) {
    const lessons = await this.prisma.lesson.findMany({
      where: { courseId, visibility: 'visible' },
      orderBy: [{ section: { position: 'asc' } }, { position: 'asc' }],
      select: { id: true, title: true },
    });
    const completed = await this.prisma.lessonProgress.findMany({
      where: { enrollmentId, completed: true },
      select: { lessonId: true },
    });
    const done = new Set(completed.map((c) => c.lessonId));
    const next = lessons.find((l) => !done.has(l.id));
    return next
      ? { id: next.id, title: next.title }
      : lessons[0]
        ? { id: lessons[0].id, title: lessons[0].title }
        : null;
  }
}
