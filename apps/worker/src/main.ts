import {
  AnnouncementPublishJob,
  CertificatePdfJob,
  EmailJob,
  NotificationFanoutJob,
  QUEUE_NAMES,
  ReportExportJob,
} from '@learnspace/shared';
import { Worker, Queue } from 'bullmq';
import { config } from 'dotenv';
import { resolve } from 'node:path';
import IORedis from 'ioredis';
import {
  announcementPublishQueueName,
  processAnnouncementPublish,
} from './processors/announcement-publish';
import {
  certificatePdfQueueName,
  processCertificatePdf,
} from './processors/certificate-pdf';
import { emailQueueName, processEmail } from './processors/email';
import {
  notificationFanoutQueueName,
  processNotificationFanout,
} from './processors/notification-fanout';
import { processReportExport, reportExportQueueName } from './processors/report-export';

config({ path: resolve(process.cwd(), '../../.env') });
config({ path: resolve(process.cwd(), '.env') });

const redisUrl = process.env.REDIS_URL;
if (!redisUrl) {
  console.error('REDIS_URL is required for the worker');
  process.exit(1);
}

const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });

const queueOpts = { connection };

const emailQueue = new Queue<EmailJob>(QUEUE_NAMES.email, queueOpts);
const fanoutQueue = new Queue<NotificationFanoutJob>(QUEUE_NAMES.notificationFanout, queueOpts);

new Worker<CertificatePdfJob>(
  certificatePdfQueueName,
  async (job) => processCertificatePdf(job, emailQueue),
  queueOpts,
);

new Worker<EmailJob>(emailQueueName, processEmail, queueOpts);

new Worker<AnnouncementPublishJob>(
  announcementPublishQueueName,
  async (job) => processAnnouncementPublish(job, fanoutQueue),
  queueOpts,
);

new Worker<NotificationFanoutJob>(
  notificationFanoutQueueName,
  async (job) => processNotificationFanout(job, emailQueue),
  queueOpts,
);

new Worker<ReportExportJob>(
  reportExportQueueName,
  async (job) => processReportExport(job, emailQueue),
  queueOpts,
);

console.log('LearnSpace worker started (certificates, email, announcements, reports)');