import { EmailJob, NotificationFanoutJob, QUEUE_NAMES } from '@learnspace/shared';
import { EnrollmentStatus } from '@prisma/client';
import { Job, Queue } from 'bullmq';
import { prisma } from '../prisma';

async function resolveAudienceUserIds(announcement: {
  organizationId: string;
  audience: string;
  courseId: string | null;
}) {
  if (announcement.audience === 'organization') {
    const users = await prisma.user.findMany({
      where: { organizationId: announcement.organizationId, status: 'active' },
      select: { id: true },
    });
    return users.map((u) => u.id);
  }

  if (announcement.audience === 'course_students' && announcement.courseId) {
    const enrollments = await prisma.enrollment.findMany({
      where: {
        organizationId: announcement.organizationId,
        courseId: announcement.courseId,
        status: { in: [EnrollmentStatus.active, EnrollmentStatus.completed] },
        accessGranted: true,
      },
      select: { studentId: true },
    });
    return enrollments.map((e) => e.studentId);
  }

  if (announcement.audience === 'instructors') {
    const roles = await prisma.role.findMany({
      where: {
        organizationId: announcement.organizationId,
        key: { in: ['instructor', 'org_admin'] },
      },
      select: { id: true },
    });
    const roleIds = roles.map((r) => r.id);
    const userRoles = await prisma.userRole.findMany({
      where: { organizationId: announcement.organizationId, roleId: { in: roleIds } },
      select: { userId: true },
    });
    return [...new Set(userRoles.map((ur) => ur.userId))];
  }

  return [];
}

export async function processNotificationFanout(
  job: Job<NotificationFanoutJob>,
  emailQueue: Queue<EmailJob>,
) {
  const announcement = await prisma.announcement.findUnique({
    where: { id: job.data.announcementId },
  });
  if (!announcement || announcement.status !== 'published') {
    return;
  }

  const userIds = await resolveAudienceUserIds(announcement);
  if (userIds.length === 0) {
    return;
  }

  await prisma.notification.createMany({
    data: userIds.map((userId) => ({
      organizationId: announcement.organizationId,
      userId,
      type: 'announcement',
      title: announcement.title,
      body: announcement.body,
      link: announcement.courseId ? '/student/announcements' : null,
    })),
  });

  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, email: true },
  });

  for (const user of users) {
    const pref = await prisma.notificationPreference.findUnique({
      where: {
        userId_channel_type: { userId: user.id, channel: 'email', type: 'announcement' },
      },
    });
    if (pref && !pref.enabled) {
      continue;
    }
    await emailQueue.add('send', {
      to: user.email,
      subject: announcement.title,
      text: announcement.body,
    });
  }
}

export const notificationFanoutQueueName = QUEUE_NAMES.notificationFanout;
