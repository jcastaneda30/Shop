import { Prisma } from '../../../generated/prisma/client';

/** True when the error is a unique constraint violation (Prisma code P2002). */
export const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';
