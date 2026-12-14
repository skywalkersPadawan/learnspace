import { AnnouncementPublishJob, NotificationFanoutJob, QUEUE_NAMES } from '@learnspace/shared';
import { Job, Queue } from 'bullmq';
import { prisma } from '../prisma';

export async function processAnnouncementPublish(
  job: Job<AnnouncementPublishJob>,
  fanoutQueue: Queue<NotificationFanoutJob>,
) {
  const announcement = await prisma.announcement.findUnique({
    where: { id: job.data.announcementId },
  });
  if (!announcement || announcement.status === 'published') {
    return;
  }

  await prisma.announcement.update({
    where: { id: announcement.id },
    data: { status: 'published' },
  });

  await fanoutQueue.add('fanout', { announcementId: announcement.id });
}

export const announcementPublishQueueName = QUEUE_NAMES.announcementPublish;
