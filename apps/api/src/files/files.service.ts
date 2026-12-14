import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { CourseStatus, EnrollmentStatus } from '@prisma/client';
import { JwtPayload } from '../auth/auth.types';
import { resolveOrganizationId } from '../common/org.util';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from './storage.service';

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async uploadFile(user: JwtPayload, file: Express.Multer.File, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    if (!file) {
      throw new NotFoundException('File is required');
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new PayloadTooLargeException('File exceeds the 50 MB limit');
    }

    const key = this.storage.buildObjectKey(orgId, file.originalname);
    const stored = await this.storage.uploadObject({
      key,
      body: file.buffer,
      mimeType: file.mimetype || 'application/octet-stream',
    });

    return this.prisma.uploadedFile.create({
      data: {
        organizationId: orgId,
        uploadedBy: user.sub,
        bucket: stored.bucket,
        objectKey: stored.key,
        originalName: file.originalname,
        mimeType: file.mimetype || 'application/octet-stream',
        sizeBytes: file.size,
        visibility: 'private',
      },
    });
  }

  async getFileMetadata(user: JwtPayload, fileId: string, organizationId?: string) {
    const file = await this.findAuthorizedFile(user, fileId, organizationId);
    return file;
  }

  async getDownloadUrl(user: JwtPayload, fileId: string, organizationId?: string) {
    const file = await this.findAuthorizedFile(user, fileId, organizationId);
    const url = await this.storage.getDownloadUrl(file.objectKey);
    return {
      fileId: file.id,
      url,
      originalName: file.originalName,
      mimeType: file.mimeType,
      expiresInSeconds: 900,
    };
  }

  private async findAuthorizedFile(user: JwtPayload, fileId: string, organizationId?: string) {
    const orgId = resolveOrganizationId(user, organizationId);
    const file = await this.prisma.uploadedFile.findFirst({
      where: { id: fileId, organizationId: orgId },
    });
    if (!file) {
      throw new NotFoundException('File not found');
    }

    const canManage =
      user.permissions.includes('courses.manage') || user.permissions.includes('users.manage');
    const isOwner = file.uploadedBy === user.sub;

    if (canManage || isOwner) {
      return file;
    }

    if (user.permissions.includes('learning.access')) {
      const allowed = await this.canAccessViaEnrollment(user.sub, orgId, fileId);
      if (allowed) {
        return file;
      }
    }

    throw new ForbiddenException('You cannot access this file');
  }

  private async canAccessViaEnrollment(studentId: string, orgId: string, fileId: string) {
    const courseIds = new Set<string>();

    const courses = await this.prisma.course.findMany({
      where: {
        organizationId: orgId,
        status: CourseStatus.published,
        OR: [{ thumbnailFileId: fileId }],
      },
      select: { id: true },
    });
    for (const c of courses) courseIds.add(c.id);

    const lessons = await this.prisma.lesson.findMany({
      where: {
        OR: [
          { videoFileId: fileId },
          { documentFileId: fileId },
          { resources: { some: { fileId } } },
        ],
        course: { organizationId: orgId },
      },
      select: { courseId: true },
    });
    for (const l of lessons) courseIds.add(l.courseId);

    const assignmentAttachments = await this.prisma.assignmentAttachment.findMany({
      where: { fileId },
      select: { assignment: { select: { courseId: true, organizationId: true } } },
    });
    for (const row of assignmentAttachments) {
      if (row.assignment.organizationId === orgId) {
        courseIds.add(row.assignment.courseId);
      }
    }

    const certificate = await this.prisma.certificate.findFirst({
      where: {
        fileId,
        enrollment: { studentId },
        organizationId: orgId,
        status: 'issued',
      },
    });
    if (certificate) {
      return true;
    }

    const submissionFiles = await this.prisma.submissionFile.findMany({
      where: {
        fileId,
        submission: { studentId, assignment: { organizationId: orgId } },
      },
      select: {
        submission: { select: { studentId: true, assignment: { select: { courseId: true } } } },
      },
    });
    for (const row of submissionFiles) {
      courseIds.add(row.submission.assignment.courseId);
    }

    if (courseIds.size === 0) {
      return false;
    }

    const enrollment = await this.prisma.enrollment.findFirst({
      where: {
        studentId,
        organizationId: orgId,
        courseId: { in: [...courseIds] },
        status: { in: [EnrollmentStatus.active, EnrollmentStatus.completed] },
        accessGranted: true,
      },
    });

    if (enrollment) {
      return true;
    }

    const thumbnailOnly =
      courses.length > 0 && lessons.length === 0 && courses.every((c) => courseIds.has(c.id));
    return thumbnailOnly;
  }
}
