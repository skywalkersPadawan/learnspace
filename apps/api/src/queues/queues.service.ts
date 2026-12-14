import {
  AnnouncementPublishJob,
  CertificatePdfJob,
  EmailJob,
  NotificationFanoutJob,
  QUEUE_NAMES,
  ReportExportJob,
} from '@learnspace/shared';
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job, Queue, QueueOptions } from 'bullmq';
import IORedis from 'ioredis';

@Injectable()
export class QueuesService implements OnModuleDestroy {
  private readonly logger = new Logger(QueuesService.name);
  private readonly connection: IORedis;
  private readonly queues = new Map<string, Queue>();
  private readonly enabled: boolean;

  constructor(private readonly config: ConfigService) {
    const url = this.config.get<string>('REDIS_URL');
    this.enabled = Boolean(url);
    if (this.enabled && url) {
      this.connection = new IORedis(url, { maxRetriesPerRequest: null });
    } else {
      this.connection = null as unknown as IORedis;
      this.logger.warn('REDIS_URL is not set; background jobs will not be enqueued.');
    }
  }

  private queueOptions(): QueueOptions {
    return {
      connection: this.connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    };
  }

  private getQueue(name: string) {
    if (!this.enabled) {
      return null;
    }
    let queue = this.queues.get(name);
    if (!queue) {
      queue = new Queue(name, this.queueOptions());
      this.queues.set(name, queue);
    }
    return queue;
  }

  async enqueueCertificatePdf(data: CertificatePdfJob) {
    return this.addJob(QUEUE_NAMES.certificatePdf, 'generate', data);
  }

  async enqueueEmail(data: EmailJob) {
    return this.addJob(QUEUE_NAMES.email, 'send', data);
  }

  async enqueueAnnouncementPublish(data: AnnouncementPublishJob, delayMs?: number) {
    return this.addJob(QUEUE_NAMES.announcementPublish, 'publish', data, { delay: delayMs });
  }

  async enqueueNotificationFanout(data: NotificationFanoutJob) {
    return this.addJob(QUEUE_NAMES.notificationFanout, 'fanout', data);
  }

  async enqueueReportExport(data: ReportExportJob) {
    return this.addJob(QUEUE_NAMES.reportExport, 'export', data);
  }

  private async addJob<T>(
    queueName: string,
    jobName: string,
    data: T,
    opts?: { delay?: number },
  ): Promise<Job<T> | null> {
    const queue = this.getQueue(queueName);
    if (!queue) {
      this.logger.warn(`Skipped job ${queueName}/${jobName} (Redis unavailable)`);
      return null;
    }
    return queue.add(jobName, data, opts);
  }

  async onModuleDestroy() {
    await Promise.all([...this.queues.values()].map((q) => q.close()));
    if (this.connection) {
      await this.connection.quit();
    }
  }
}
