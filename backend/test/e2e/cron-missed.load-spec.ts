/**
 * Load / niezawodność Cron — markMissedDoses przy dużej liczbie PENDING.
 * CR-01: 1000 przeterminowanych PENDING → MISSED w jednym przebiegu joba
 *
 * DB: izolowany Postgres e2e (port 5434). Push zaślepiony.
 *
 *   npm run test:load:cron
 */

import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { CronService } from '../../src/cron/cron.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { NotificationsService } from '../../src/notifications/notifications.service';
import { closeDbPool, dbQuery, resetDatabase } from './helpers/db';
import {
  buildLoadReport,
  LoadReport,
  RENDER_FREE_LIKE_LIMITS,
} from '../load/load-metrics';

const PENDING_COUNT = Number(process.env.LOAD_CRON_PENDING || 1000);
/** Soft gate: jeden przebieg joba na 1000 wierszach (lokalnie / ograniczona DB). */
const MAX_JOB_MS = Number(process.env.LOAD_CRON_MAX_MS || 120000);

function writeReport(report: LoadReport): void {
  const dir = path.join(__dirname, '..', 'load', 'results');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${report.id}-${Date.now()}.json`);
  const latest = path.join(dir, `${report.id}-latest.json`);
  const json = JSON.stringify(report, null, 2);
  fs.writeFileSync(file, json);
  fs.writeFileSync(latest, json);
}

async function seedPastPendingDoses(userId: string, count: number): Promise<void> {
  const scheduleId = randomUUID();
  await dbQuery(
    `INSERT INTO "Schedule" (id, "userId", dosage, time, type, medication, "daysOfWeek", "createdAt", "updatedAt")
     VALUES ($1, $2, '1', '08:00', 'DAILY', 'CronLoadMed', '{}', NOW(), NOW())`,
    [scheduleId, userId],
  );

  // scheduledAt 30 min temu → poza oknem 5 min → job powinien oznaczyć MISSED
  const baseTime = Date.now() - 30 * 60 * 1000;
  const values: string[] = [];
  const params: unknown[] = [];
  for (let i = 0; i < count; i++) {
    const id = randomUUID();
    const scheduledAt = new Date(baseTime - i * 1000);
    const base = params.length;
    values.push(
      `($${base + 1}, $${base + 2}, 'PENDING'::"LogStatus", $${base + 3}, NOW())`,
    );
    params.push(id, scheduleId, scheduledAt.toISOString());
  }
  await dbQuery(
    `INSERT INTO "DoseLog" (id, "scheduleId", status, "scheduledAt", "createdAt")
     VALUES ${values.join(',')}`,
    params,
  );
}

describe('Load — Cron markMissedDoses (CR-01)', () => {
  let moduleRef: TestingModule;
  let cron: CronService;
  let prisma: PrismaService;

  const notifications = {
    formatUserName: jest.fn().mockReturnValue('Daniel'),
    formatMedName: jest.fn().mockReturnValue('lek'),
    notifyDoseMissed: jest.fn().mockResolvedValue(undefined),
    sendDoseMissedReminder: jest.fn().mockResolvedValue(undefined),
    notifyDoseTaken: jest.fn(),
    sendMedicationReminder: jest.fn(),
    sendMoodCheckReminder: jest.fn(),
    processInventoryAlerts: jest.fn(),
  };

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      providers: [
        CronService,
        PrismaService,
        { provide: NotificationsService, useValue: notifications },
      ],
    }).compile();

    prisma = moduleRef.get(PrismaService);
    await prisma.onModuleInit();
    cron = moduleRef.get(CronService);
  }, 120000);

  afterAll(async () => {
    await prisma.onModuleDestroy();
    await moduleRef.close();
    await closeDbPool();
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    await resetDatabase();
  });

  describe('CR-01 markMissedDoses under PENDING volume', () => {
    it('marks all overdue PENDING as MISSED in one job run', async () => {
      const userId = randomUUID();
      await dbQuery(
        `INSERT INTO "User" (id, email, password, role, "roleSelected", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, 'DEPENDENT'::"Role", true, NOW(), NOW())`,
        [userId, 'cron.load@test.pl', 'hash'],
      );

      await seedPastPendingDoses(userId, PENDING_COUNT);

      const before = await dbQuery<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM "DoseLog" WHERE status = 'PENDING'`,
      );
      expect(Number(before[0].count)).toBe(PENDING_COUNT);

      const t0 = Date.now();
      await cron.markMissedDoses();
      const jobMs = Date.now() - t0;

      const pendingLeft = await dbQuery<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM "DoseLog" WHERE status = 'PENDING'`,
      );
      const missed = await dbQuery<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM "DoseLog" WHERE status = 'MISSED'`,
      );

      const ok = Number(pendingLeft[0].count) === 0 && Number(missed[0].count) === PENDING_COUNT;
      const report = buildLoadReport({
        id: 'CR-01',
        label: `Cron markMissedDoses — ${PENDING_COUNT} PENDING → MISSED (jeden przebieg)`,
        concurrency: 1,
        samples: [{ ok, status: ok ? 200 : 500, ms: jobMs }],
        dbVolume: {
          pendingBefore: PENDING_COUNT,
          missedAfter: Number(missed[0].count),
          pendingLeft: Number(pendingLeft[0].count),
        },
        wallClockMs: jobMs,
        environment: {
          ...RENDER_FREE_LIKE_LIMITS,
          note: 'Job Cron lokalnie vs Postgres e2e (limitowana DB); push zaślepiony.',
        },
      });
      writeReport(report);

      expect(Number(pendingLeft[0].count)).toBe(0);
      expect(Number(missed[0].count)).toBe(PENDING_COUNT);
      expect(notifications.notifyDoseMissed).toHaveBeenCalled();
      expect(jobMs).toBeLessThanOrEqual(MAX_JOB_MS);
    }, 180000);
  });
});
