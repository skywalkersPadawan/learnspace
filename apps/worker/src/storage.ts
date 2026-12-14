import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';

const endpoint = process.env.MINIO_ENDPOINT ?? 'localhost';
const port = process.env.MINIO_PORT ?? '9000';
const useSsl = process.env.MINIO_USE_SSL === 'true';
const accessKey = process.env.MINIO_ACCESS_KEY ?? 'learnspace';
const secretKey = process.env.MINIO_SECRET_KEY ?? 'learnspace123';
const bucket = process.env.MINIO_BUCKET ?? 'learnspace';

const client = new S3Client({
  region: 'us-east-1',
  endpoint: `${useSsl ? 'https' : 'http'}://${endpoint}:${port}`,
  forcePathStyle: true,
  credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
});

let bucketReady = false;

async function ensureBucket() {
  if (bucketReady) return;
  try {
    await client.send(new HeadBucketCommand({ Bucket: bucket }));
  } catch {
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
  }
  bucketReady = true;
}

export async function uploadBuffer(params: {
  organizationId: string;
  originalName: string;
  mimeType: string;
  body: Buffer;
}) {
  await ensureBucket();
  const safeName = params.originalName.replace(/[^\w.-]+/g, '_');
  const key = `orgs/${params.organizationId}/${randomUUID()}-${safeName}`;
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: params.body,
      ContentType: params.mimeType,
    }),
  );
  return { bucket, key };
}
