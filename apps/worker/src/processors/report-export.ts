import { EmailJob, ReportExportJob, QUEUE_NAMES } from '@learnspace/shared';
import { Job, Queue } from 'bullmq';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { prisma } from '../prisma';
import { uploadBuffer } from '../storage';

async function fetchReportRows(job: ReportExportJob) {
  const { organizationId, filters } = job;
  const from = filters.from ? new Date(filters.from) : undefined;
  const to = filters.to ? new Date(filters.to) : undefined;

  if (job.reportKey === 'enrollments' || job.reportKey === 'completions') {
    return prisma.enrollment.findMany({
      where: {
        organizationId,
        ...(filters.courseId ? { courseId: filters.courseId } : {}),
        ...(from || to
          ? {
              enrolledAt: {
                ...(from ? { gte: from } : {}),
                ...(to ? { lte: to } : {}),
              },
            }
          : {}),
        ...(job.reportKey === 'completions' ? { status: 'completed' } : {}),
      },
      include: {
        course: { select: { title: true } },
        student: { select: { firstName: true, lastName: true, email: true } },
        courseProgress: { select: { percent: true } },
      },
      orderBy: { enrolledAt: 'desc' },
      take: 5000,
    });
  }

  if (job.reportKey === 'certificates') {
    return prisma.certificate.findMany({
      where: {
        organizationId,
        status: 'issued',
        ...(filters.courseId ? { courseId: filters.courseId } : {}),
        ...(from || to
          ? {
              issuedAt: {
                ...(from ? { gte: from } : {}),
                ...(to ? { lte: to } : {}),
              },
            }
          : {}),
      },
      include: {
        course: { select: { title: true } },
        enrollment: {
          select: { student: { select: { firstName: true, lastName: true, email: true } } },
        },
      },
      orderBy: { issuedAt: 'desc' },
      take: 5000,
    });
  }

  return [];
}

function rowsToCsv(rows: Record<string, unknown>[]) {
  if (rows.length === 0) {
    return 'No data\n';
  }
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.join(','),
    ...rows.map((row) =>
      headers.map((h) => JSON.stringify(row[h] ?? '')).join(','),
    ),
  ];
  return lines.join('\n');
}

async function rowsToXlsx(rows: Record<string, unknown>[]) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Report');
  if (rows.length === 0) {
    sheet.addRow(['No data']);
  } else {
    const headers = Object.keys(rows[0]);
    sheet.addRow(headers);
    for (const row of rows) {
      sheet.addRow(headers.map((h) => row[h]));
    }
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

async function rowsToPdf(title: string, rows: Record<string, unknown>[]) {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.fontSize(16).text(title);
    doc.moveDown();
    if (rows.length === 0) {
      doc.text('No data');
    } else {
      for (const row of rows.slice(0, 200)) {
        doc.fontSize(10).text(JSON.stringify(row));
        doc.moveDown(0.25);
      }
    }
    doc.end();
  });
}

function flattenEnrollments(rows: Awaited<ReturnType<typeof fetchReportRows>>) {
  return rows.map((row) => {
    if ('student' in row && row.student && 'course' in row) {
      const e = row as {
        id: string;
        status: string;
        enrolledAt: Date;
        course: { title: string };
        student: { firstName: string; lastName: string; email: string };
        courseProgress: { percent: number } | null;
      };
      return {
        enrollmentId: e.id,
        course: e.course.title,
        student: `${e.student.firstName} ${e.student.lastName}`,
        email: e.student.email,
        status: e.status,
        percent: e.courseProgress?.percent ?? 0,
        enrolledAt: e.enrolledAt.toISOString(),
      };
    }
    const c = row as {
      certificateNumber: string;
      issuedAt: Date | null;
      course: { title: string };
      enrollment: { student: { firstName: string; lastName: string; email: string } };
    };
    return {
      certificateNumber: c.certificateNumber,
      course: c.course.title,
      student: `${c.enrollment.student.firstName} ${c.enrollment.student.lastName}`,
      email: c.enrollment.student.email,
      issuedAt: c.issuedAt?.toISOString() ?? '',
    };
  });
}

export async function processReportExport(job: Job<ReportExportJob>, emailQueue: Queue<EmailJob>) {
  const raw = await fetchReportRows(job.data);
  const rows = flattenEnrollments(raw);
  const title = `LearnSpace ${job.data.reportKey} report`;

  let body: Buffer;
  let mimeType: string;
  let extension: string;

  if (job.data.format === 'csv') {
    body = Buffer.from(rowsToCsv(rows), 'utf8');
    mimeType = 'text/csv';
    extension = 'csv';
  } else if (job.data.format === 'xlsx') {
    body = await rowsToXlsx(rows);
    mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    extension = 'xlsx';
  } else {
    body = await rowsToPdf(title, rows);
    mimeType = 'application/pdf';
    extension = 'pdf';
  }

  const stored = await uploadBuffer({
    organizationId: job.data.organizationId,
    originalName: `${job.data.reportKey}-${Date.now()}.${extension}`,
    mimeType,
    body,
  });

  const file = await prisma.uploadedFile.create({
    data: {
      organizationId: job.data.organizationId,
      uploadedBy: job.data.requestedByUserId,
      bucket: stored.bucket,
      objectKey: stored.key,
      originalName: `${job.data.reportKey}.${extension}`,
      mimeType,
      sizeBytes: body.length,
      visibility: 'private',
    },
  });

  await prisma.notification.create({
    data: {
      organizationId: job.data.organizationId,
      userId: job.data.requestedByUserId,
      type: 'report',
      title: 'Report export ready',
      body: `Your ${job.data.reportKey} export (${job.data.format}) is ready.`,
      link: `/admin/reports`,
    },
  });

  const requester = await prisma.user.findUnique({
    where: { id: job.data.requestedByUserId },
    select: { email: true },
  });
  if (requester) {
    await emailQueue.add('send', {
      to: requester.email,
      subject: 'LearnSpace report export ready',
      text: `Export ${job.data.reportKey} (${job.data.format}) file id: ${file.id}`,
    });
  }
}

export const reportExportQueueName = QUEUE_NAMES.reportExport;