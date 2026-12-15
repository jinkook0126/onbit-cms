import { readdirSync } from 'node:fs';
import path from 'node:path';

import { PrismaPg } from '@prisma/adapter-pg';

import { requiredServerEnv } from '~/lib/env.server';

import { PrismaClient } from '../../generated/prisma/client';

const globalForPrisma = globalThis as typeof globalThis & {
  prisma?: PrismaClient;
  prismaMigration?: string;
};

function createPrismaClient(): PrismaClient {
  const adapter = new PrismaPg({ connectionString: requiredServerEnv('DATABASE_URL') });
  return new PrismaClient({ adapter });
}

function latestMigrationName(): string {
  const directory = path.join(process.cwd(), 'prisma', 'migrations');
  const names = readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  return names[names.length - 1] ?? '';
}

function resolvePrismaClient(): PrismaClient {
  if (process.env.NODE_ENV === 'production') {
    return createPrismaClient();
  }

  // 개발 서버는 프로세스를 유지한 채 PrismaClient를 재사용한다.
  // generate 이전 인스턴스에는 새 모델이 없으므로, 마이그레이션이 바뀌면 새로 만든다.
  const migration = latestMigrationName();
  if (globalForPrisma.prisma && globalForPrisma.prismaMigration === migration) {
    return globalForPrisma.prisma;
  }

  const previous = globalForPrisma.prisma;
  const client = createPrismaClient();
  globalForPrisma.prisma = client;
  globalForPrisma.prismaMigration = migration;
  if (previous) {
    void previous.$disconnect();
  }
  return client;
}

export const prisma: PrismaClient = resolvePrismaClient();
