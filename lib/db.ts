/**
 * lib/db.ts
 *
 * Prisma client singleton. Next.js hot-reloads route modules in dev,
 * which would otherwise create a new PrismaClient (and a new SQLite
 * connection) on every edit; stashing it on `globalThis` avoids that.
 *
 * Author: Hanaan Mir
 */

import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma: PrismaClient = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
