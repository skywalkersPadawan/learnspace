import { CertificatePdfJob, EmailJob, QUEUE_NAMES } from '@learnspace/shared';
import { CertificateStatus } from '@prisma/client';
import { Job, Queue } from 'bullmq';
import PDFDocument from 'pdfkit';
import { prisma } from '../prisma';
import { uploadBuffer } from '../storage';

async function renderCertificatePdf(data: {
  studentName: string;
  courseTitle: string;
  organizationName: string;
  certificateNumber: string;
  issuedAt: Date;
}) {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 72 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(26).text('Certificate of Completion', { align: 'center' });
    doc.moveDown();
    doc.fontSize(14).text('This certifies that', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(22).text(data.studentName, { align: 'center' });
    doc.moveDown();
    doc.fontSize(14).text(`has completed the course`, { align: 'center' });
    doc.fontSize(18).text(data.courseTitle, { align: 'center' });
    doc.moveDown();
    doc.fontSize(12).text(data.organizationName, { align: 'center' });
    doc.moveDown();
    doc
      .fontSize(11)
      .text(`Certificate number: ${data.certificateNumber}`, { align: 'center' })
      .text(`Issued: ${data.issuedAt.toISOString().slice(0, 10)}`, { align: 'center' });
    doc.end();
  });
}

export async function processCertificatePdf(
  job: Job<CertificatePdfJob>,
  emailQueue: Queue<EmailJob>,
) {
  const certificate = await prisma.certificate.findUnique({
    where: { id: job.data.certificateId },
    include: {
      enrollment: {
        include: { student: { select: { firstName: true, lastName: true, email: true } } },
      },
      course: { select: { title: true } },
      organization: { select: { name: true } },
    },
  });
  if (!certificate) {
    return;
  }

  try {
    const student = certificate.enrollment.student;
    const studentName = `${student.firstName} ${student.lastName}`.trim();
    const issuedAt = new Date();
    const pdf = await renderCertificatePdf({
      studentName,
      courseTitle: certificate.course.title,
      organizationName: certificate.organization.name,
      certificateNumber: certificate.certificateNumber,
      issuedAt,
    });

    const stored = await uploadBuffer({
      organizationId: certificate.organizationId,
      originalName: `${certificate.certificateNumber}.pdf`,
      mimeType: 'application/pdf',
      body: pdf,
    });

    const file = await prisma.uploadedFile.create({
      data: {
        organizationId: certificate.organizationId,
        uploadedBy: certificate.enrollment.studentId,
        bucket: stored.bucket,
        objectKey: stored.key,
        originalName: `${certificate.certificateNumber}.pdf`,
        mimeType: 'application/pdf',
        sizeBytes: pdf.length,
        visibility: 'private',
      },
    });

    await prisma.certificate.update({
      where: { id: certificate.id },
      data: {
        status: CertificateStatus.issued,
        issuedAt,
        fileId: file.id,
      },
    });

    await prisma.auditLog.create({
      data: {
        organizationId: certificate.organizationId,
        actorId: null,
        action: 'certificate.issued',
        entityType: 'certificate',
        entityId: certificate.id,
        metadata: { fileId: file.id },
      },
    });

    await prisma.notification.create({
      data: {
        organizationId: certificate.organizationId,
        userId: certificate.enrollment.studentId,
        type: 'certificate',
        title: 'Certificate ready',
        body: `Your certificate for ${certificate.course.title} is ready to download.`,
        link: `/student/certificates`,
      },
    });

    await emailQueue.add('send', {
      to: student.email,
      subject: 'Your LearnSpace certificate is ready',
      text: `Your certificate for ${certificate.course.title} has been issued.`,
    });
  } catch (error) {
    await prisma.certificate.update({
      where: { id: certificate.id },
      data: { status: CertificateStatus.failed },
    });
    throw error;
  }
}

export const certificatePdfQueueName = QUEUE_NAMES.certificatePdf;
