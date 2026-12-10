import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { SEED_PRODUCTS, imageObjectKey } from './seed-data';

// Uploads prisma/seed-images/<productId>/<position>.webp to the images bucket,
// under the same object keys the seed stores. Works against LocalStack and AWS.
async function main(): Promise<void> {
  const bucket = process.env.IMAGES_BUCKET ?? 'product-images';
  const endpoint = process.env.AWS_ENDPOINT_URL || undefined;
  const s3 = new S3Client({
    region: process.env.AWS_REGION,
    endpoint,
    forcePathStyle: endpoint !== undefined,
  });

  let uploaded = 0;
  for (const product of SEED_PRODUCTS) {
    for (const position of product.images.keys()) {
      const body = await readFile(
        join(__dirname, 'seed-images', product.id, `${position}.webp`),
      );
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: imageObjectKey(product.id, position),
          Body: body,
          ContentType: 'image/webp',
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      );
      uploaded += 1;
    }
  }
  console.log(`Uploaded ${uploaded} images to ${bucket}.`);
}

void main();
