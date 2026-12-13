import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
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

  async uploadFile(
    user: JwtPayload,
    file: Express.Multer.File,
    organizationId?: string,
  ) {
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

  private async findAuthorizedFile(
    user: JwtPayload,
    fileId: string,
    organizationId?: string,
  ) {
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

    if (!canManage && !isOwner) {
      throw new ForbiddenException('You cannot access this file');
    }

    return file;
  }
}