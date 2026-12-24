import { PrismaClient } from "@prisma/client";
import { settings } from "./env.js";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    datasourceUrl: settings.DATABASE_URL || undefined,
    log: settings.APP_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (settings.APP_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
