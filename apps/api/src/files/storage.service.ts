import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private client!: S3Client;
  private bucket!: string;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    const endpoint = this.config.get<string>('MINIO_ENDPOINT') ?? 'localhost';
    const port = this.config.get<string>('MINIO_PORT') ?? '9000';
    const useSsl = this.config.get<string>('MINIO_USE_SSL') === 'true';
    const accessKey = this.config.get<string>('MINIO_ACCESS_KEY') ?? 'learnspace';
    const secretKey = this.config.get<string>('MINIO_SECRET_KEY') ?? 'learnspace123';
    this.bucket = this.config.get<string>('MINIO_BUCKET') ?? 'learnspace';

    this.client = new S3Client({
      region: 'us-east-1',
      endpoint: `${useSsl ? 'https' : 'http'}://${endpoint}:${port}`,
      forcePathStyle: true,
      credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
    });

    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      try {
        await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
        this.logger.log(`Created MinIO bucket "${this.bucket}"`);
      } catch (error) {
        this.logger.warn(
          `MinIO bucket "${this.bucket}" is not reachable yet. Uploads will fail until MinIO is running.`,
        );
        this.logger.debug(String(error));
      }
    }
  }

  buildObjectKey(organizationId: string, originalName: string) {
    const safeName = originalName.replace(/[^\w.-]+/g, '_');
    return `orgs/${organizationId}/${randomUUID()}-${safeName}`;
  }

  async uploadObject(params: {
    key: string;
    body: Buffer;
    mimeType: string;
  }) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: params.key,
        Body: params.body,
        ContentType: params.mimeType,
      }),
    );
    return { bucket: this.bucket, key: params.key };
  }

  async getDownloadUrl(key: string, expiresInSeconds = 900) {
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: key });
    return getSignedUrl(this.client, command, { expiresIn: expiresInSeconds });
  }

  async getObjectStream(key: string) {
    const response = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    return response;
  }
}