export const QUEUE_NAMES = {
  certificatePdf: 'certificate-pdf',
  email: 'email',
  announcementPublish: 'announcement-publish',
  notificationFanout: 'notification-fanout',
  reportExport: 'report-export',
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

export type CertificatePdfJob = {
  certificateId: string;
};

export type EmailJob = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

export type AnnouncementPublishJob = {
  announcementId: string;
};

export type NotificationFanoutJob = {
  announcementId: string;
};

export type ReportExportJob = {
  reportKey: string;
  format: 'csv' | 'xlsx' | 'pdf';
  organizationId: string;
  requestedByUserId: string;
  filters: {
    from?: string;
    to?: string;
    courseId?: string;
    instructorId?: string;
  };
};
