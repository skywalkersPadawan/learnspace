import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { FilesService } from './files.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from './storage.service';
import { JwtPayload } from '../auth/auth.types';

describe('FilesService authorization', () => {
  const storage = {
    getDownloadUrl: jest.fn(),
  } as unknown as StorageService;

  const prisma = {
    uploadedFile: { findFirst: jest.fn() },
    course: { findMany: jest.fn().mockResolvedValue([]) },
    lesson: { findMany: jest.fn().mockResolvedValue([{ courseId: 'course-1' }]) },
    assignmentAttachment: { findMany: jest.fn().mockResolvedValue([]) },
    certificate: { findFirst: jest.fn().mockResolvedValue(null) },
    submissionFile: { findMany: jest.fn().mockResolvedValue([]) },
    enrollment: { findFirst: jest.fn().mockResolvedValue(null) },
  } as unknown as PrismaService;

  const studentUser: JwtPayload = {
    sub: 'student-1',
    email: 'student@apex.local',
    organizationId: 'org-1',
    roles: ['student'],
    permissions: ['learning.access'],
  };

  let service: FilesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new FilesService(prisma, storage);
    (prisma.uploadedFile.findFirst as jest.Mock).mockResolvedValue({
      id: 'file-1',
      organizationId: 'org-1',
      uploadedBy: 'instructor-1',
      objectKey: 'org/file.pdf',
      originalName: 'lesson.pdf',
      mimeType: 'application/pdf',
    });
  });

  it('denies download when the student is not enrolled in the related course', async () => {
    await expect(service.getDownloadUrl(studentUser, 'file-1')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('allows download when enrollment grants course access', async () => {
    (prisma.enrollment.findFirst as jest.Mock).mockResolvedValue({ id: 'enroll-1' });
    (storage.getDownloadUrl as jest.Mock).mockResolvedValue('https://example.com/signed');

    const result = await service.getDownloadUrl(studentUser, 'file-1');
    expect(result.url).toBe('https://example.com/signed');
  });

  it('returns not found for missing files', async () => {
    (prisma.uploadedFile.findFirst as jest.Mock).mockResolvedValue(null);
    await expect(service.getDownloadUrl(studentUser, 'missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
