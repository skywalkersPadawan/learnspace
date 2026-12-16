import { EnrollmentStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type Db = PrismaService | Prisma.TransactionClient;

export function computeCourseProgressPercent(lessonsTotal: number, lessonsCompleted: number) {
  if (lessonsTotal <= 0) {
    return { percent: 0, completed: false };
  }
  const percent = Math.round((lessonsCompleted / lessonsTotal) * 100);
  const completed = lessonsCompleted >= lessonsTotal;
  return { percent, completed };
}

export async function countVisibleLessons(db: Db, courseId: string) {
  return db.lesson.count({
    where: { courseId, visibility: 'visible' },
  });
}

export async function findBlockingEnrollment(db: Db, courseId: string, studentId: string) {
  return db.enrollment.findFirst({
    where: {
      courseId,
      studentId,
      status: { in: [EnrollmentStatus.active, EnrollmentStatus.completed] },
    },
  });
}

export async function recomputeCourseProgress(
  db: Prisma.TransactionClient,
  enrollmentId: string,
  courseId: string,
) {
  const lessonsTotal = await countVisibleLessons(db, courseId);
  const lessonsCompleted = await db.lessonProgress.count({
    where: {
      enrollmentId,
      completed: true,
      lesson: { visibility: 'visible' },
    },
  });

  const { percent, completed: isComplete } = computeCourseProgressPercent(
    lessonsTotal,
    lessonsCompleted,
  );
  const completedAt = isComplete ? new Date() : null;

  await db.courseProgress.upsert({
    where: { enrollmentId },
    create: {
      enrollmentId,
      lessonsTotal,
      lessonsCompleted,
      percent,
      completedAt,
    },
    update: {
      lessonsTotal,
      lessonsCompleted,
      percent,
      completedAt,
    },
  });

  if (isComplete) {
    await db.enrollment.update({
      where: { id: enrollmentId },
      data: { status: EnrollmentStatus.completed, completedAt },
    });
  }

  return { lessonsTotal, lessonsCompleted, percent, completed: isComplete };
}

export async function createEnrollmentShell(
  db: Prisma.TransactionClient,
  data: {
    organizationId: string;
    courseId: string;
    studentId: string;
    source: 'manual' | 'self';
  },
) {
  const lessonsTotal = await countVisibleLessons(db, data.courseId);
  const enrollment = await db.enrollment.create({
    data: {
      organizationId: data.organizationId,
      courseId: data.courseId,
      studentId: data.studentId,
      status: EnrollmentStatus.active,
      source: data.source,
      enrolledAt: new Date(),
      courseProgress: {
        create: {
          lessonsTotal,
          lessonsCompleted: 0,
          percent: 0,
        },
      },
    },
    include: {
      course: { select: { id: true, title: true, slug: true } },
      student: { select: { id: true, firstName: true, lastName: true, email: true } },
      courseProgress: true,
    },
  });
  return enrollment;
}
