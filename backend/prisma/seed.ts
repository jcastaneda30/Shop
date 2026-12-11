import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { resolveDatabaseUrl } from '../src/shared/infrastructure/config/database-url';
import { SEED_PRODUCTS, imageObjectKey } from './seed-data';

const IMAGE_SIZE_IN_PIXELS = 800;

async function main(): Promise<void> {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({
      connectionString: resolveDatabaseUrl(process.env, 'node-pg'),
    }),
  });
  try {
    for (const { images, ...product } of SEED_PRODUCTS) {
      // Upsert by fixed ID: running the seed again resets the dummy data instead of duplicating it.
      await prisma.product.upsert({
        where: { id: product.id },
        create: product,
        update: product,
      });
      for (const [position, image] of images.entries()) {
        const data = {
          objectKey: imageObjectKey(product.id, position),
          altText: image.altText,
          width: IMAGE_SIZE_IN_PIXELS,
          height: IMAGE_SIZE_IN_PIXELS,
        };
        await prisma.productImage.upsert({
          where: { productId_position: { productId: product.id, position } },
          create: { productId: product.id, position, ...data },
          update: data,
        });
      }
    }
    const count = await prisma.product.count();
    console.log(`Seeded ${count} products.`);
  } finally {
    await prisma.$disconnect();
  }
}

void main();
