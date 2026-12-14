import { EmailJob, QUEUE_NAMES } from '@learnspace/shared';
import { Job } from 'bullmq';

export async function processEmail(job: Job<EmailJob>) {
  const from = process.env.MAIL_FROM ?? 'noreply@learnspace.local';
  console.log(
    `[email] from=${from} to=${job.data.to} subject=${job.data.subject}\n${job.data.text}`,
  );
}

export const emailQueueName = QUEUE_NAMES.email;
