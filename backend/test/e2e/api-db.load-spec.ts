/**
 * Load — API + zapytania bazodanowe na Dockerze z limitami ≈ Render Free.
 * L-01 GET schedules przy dużej liczbie Schedule
 * L-02 GET dose stats przy dużej liczbie DoseLog
 *
 * Wymaga: docker-compose.load.yml (api-load 0.5 CPU / 512 MB, port 3001)
 *
 *   npm run test:load:api
 *
 * Nie uruchamiać przeciwko Render / produkcji.
 */

import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { closeDbPool, dbQuery, resetDatabase } from './helpers/db';
import { authHeader, registerUser } from './helpers/auth';
import {
  buildLoadReport,
  LoadReport,
  LoadSample,
  NFR_TIME_LIMITS,
  RENDER_FREE_LIKE_LIMITS,
  runConcurrent,
} from '../load/load-metrics';

const BASE_URL = process.env.LOAD_BASE_URL || 'http://127.0.0.1:3001';
const CONCURRENCY = Number(process.env.LOAD_CONCURRENCY || 20);
const TOTAL_REQUESTS = Number(process.env.LOAD_REQUESTS || 100);
const SCHEDULE_COUNT = Number(process.env.LOAD_SCHEDULES || 200);
const DOSE_LOG_COUNT = Number(process.env.LOAD_DOSE_LOGS || 500);

const MAX_ERROR_RATE = 0.02;

function writeReport(report: LoadReport): void {
  const dir = path.join(__dirname, '..', 'load', 'results');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${report.id}-${Date.now()}.json`);
  const latest = path.join(dir, `${report.id}-latest.json`);
  const json = JSON.stringify(report, null, 2);
  fs.writeFileSync(file, json);
  fs.writeFileSync(latest, json);
}

async function waitForApi(url: string, timeoutMs = 120000): Promise<void> {
  const start = Date.now();
  let lastErr = '';
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await request(url).get('/');
      if (res.status === 200) return;
      lastErr = `status ${res.status}`;
    } catch (e) {
      lastErr = e instanceof Error ? e.message : String(e);
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`API load niedostępne pod ${url} (${lastErr})`);
}

async function seedSchedules(userId: string, count: number): Promise<void> {
  const values: string[] = [];
  const params: unknown[] = [];
  for (let i = 0; i < count; i++) {
    const id = randomUUID();
    const hour = String(i % 24).padStart(2, '0');
    const minute = String(i % 60).padStart(2, '0');
    const base = params.length;
    values.push(
      `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, '{}', NOW(), NOW())`,
    );
    params.push(id, userId, '1', `${hour}:${minute}`, 'DAILY', `LoadMed-${i}`);
  }
  await dbQuery(
    `INSERT INTO "Schedule" (id, "userId", dosage, time, type, medication, "daysOfWeek", "createdAt", "updatedAt")
     VALUES ${values.join(',')}`,
    params,
  );
}

async function seedDoseLogs(userId: string, logCount: number): Promise<string> {
  const scheduleId = randomUUID();
  await dbQuery(
    `INSERT INTO "Schedule" (id, "userId", dosage, time, type, medication, "daysOfWeek", "createdAt", "updatedAt")
     VALUES ($1, $2, '1', '08:00', 'DAILY', 'LoadStatsMed', '{}', NOW(), NOW())`,
    [scheduleId, userId],
  );

  const values: string[] = [];
  const params: unknown[] = [];
  const start = Date.now() - logCount * 60 * 60 * 1000;
  for (let i = 0; i < logCount; i++) {
    const id = randomUUID();
    const scheduledAt = new Date(start + i * 60 * 60 * 1000);
    const status = i % 3 === 0 ? 'MISSED' : i % 3 === 1 ? 'TAKEN' : 'PENDING';
    const base = params.length;
    values.push(`($${base + 1}, $${base + 2}, $${base + 3}::"LogStatus", $${base + 4}, NOW())`);
    params.push(id, scheduleId, status, scheduledAt.toISOString());
  }
  await dbQuery(
    `INSERT INTO "DoseLog" (id, "scheduleId", status, "scheduledAt", "createdAt")
     VALUES ${values.join(',')}`,
    params,
  );
  return scheduleId;
}

describe('Load — API + DB (Docker limits ≈ Render Free)', () => {
  beforeAll(async () => {
    process.env.LOAD_BASE_URL = BASE_URL;
    await waitForApi(BASE_URL);
  }, 180000);

  afterAll(async () => {
    await closeDbPool();
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  describe('L-01 GET schedules under volume + concurrency', () => {
    it('keeps low error rate with many Schedule rows on limited API', async () => {
      const dependent = await registerUser(BASE_URL, {
        email: 'load.l01@test.pl',
        role: 'DEPENDENT',
      });

      await seedSchedules(dependent.userId, SCHEDULE_COUNT);
      const countRows = await dbQuery<{ count: string }>(
        'SELECT COUNT(*)::text AS count FROM "Schedule" WHERE "userId" = $1',
        [dependent.userId],
      );
      expect(Number(countRows[0].count)).toBe(SCHEDULE_COUNT);

      const url = `/schedules/user/${dependent.userId}`;
      const headers = authHeader(dependent.accessToken);
      const wallStart = Date.now();

      const samples: LoadSample[] = await runConcurrent(
        TOTAL_REQUESTS,
        CONCURRENCY,
        async () => {
          const t0 = Date.now();
          const res = await request(BASE_URL).get(url).set(headers);
          return {
            ok: res.status === 200 && Array.isArray(res.body),
            status: res.status,
            ms: Date.now() - t0,
          };
        },
      );

      const report = buildLoadReport({
        id: 'L-01',
        label: 'GET /schedules/user/:id — lista przy dużej liczbie Schedule (API 0.5 CPU / 512MB)',
        concurrency: CONCURRENCY,
        samples,
        dbVolume: { schedules: SCHEDULE_COUNT },
        wallClockMs: Date.now() - wallStart,
        environment: { ...RENDER_FREE_LIKE_LIMITS, baseUrl: BASE_URL },
      });
      writeReport(report);

      expect(report.errorRate).toBeLessThanOrEqual(MAX_ERROR_RATE);
      expect(report.latencyMs.p95).toBeLessThanOrEqual(NFR_TIME_LIMITS.l01.p95Ms);
      expect(report.wallClockMs).toBeLessThanOrEqual(NFR_TIME_LIMITS.l01.wallMs);
      expect(report.successCount).toBeGreaterThan(0);
    }, NFR_TIME_LIMITS.l01.jestMs);
  });

  describe('L-02 GET dose stats under DoseLog volume + concurrency', () => {
    it('keeps low error rate with many DoseLog rows on limited API', async () => {
      const dependent = await registerUser(BASE_URL, {
        email: 'load.l02@test.pl',
        role: 'DEPENDENT',
      });

      await seedDoseLogs(dependent.userId, DOSE_LOG_COUNT);
      const countRows = await dbQuery<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM "DoseLog" dl
         JOIN "Schedule" s ON s.id = dl."scheduleId"
         WHERE s."userId" = $1`,
        [dependent.userId],
      );
      expect(Number(countRows[0].count)).toBe(DOSE_LOG_COUNT);

      const from = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString();
      const to = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const url = `/schedules/user/${dependent.userId}/stats?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
      const headers = authHeader(dependent.accessToken);
      const wallStart = Date.now();

      const samples: LoadSample[] = await runConcurrent(
        TOTAL_REQUESTS,
        CONCURRENCY,
        async () => {
          const t0 = Date.now();
          const res = await request(BASE_URL).get(url).set(headers);
          return {
            ok: res.status === 200 && res.body?.range != null,
            status: res.status,
            ms: Date.now() - t0,
          };
        },
      );

      const report = buildLoadReport({
        id: 'L-02',
        label: 'GET /schedules/user/:id/stats — DoseLog volume (API 0.5 CPU / 512MB)',
        concurrency: CONCURRENCY,
        samples,
        dbVolume: { doseLogs: DOSE_LOG_COUNT, schedules: 1 },
        wallClockMs: Date.now() - wallStart,
        environment: { ...RENDER_FREE_LIKE_LIMITS, baseUrl: BASE_URL },
      });
      writeReport(report);

      expect(report.errorRate).toBeLessThanOrEqual(MAX_ERROR_RATE);
      expect(report.latencyMs.p95).toBeLessThanOrEqual(NFR_TIME_LIMITS.l02.p95Ms);
      expect(report.wallClockMs).toBeLessThanOrEqual(NFR_TIME_LIMITS.l02.wallMs);
      expect(report.successCount).toBeGreaterThan(0);
    }, NFR_TIME_LIMITS.l02.jestMs);
  });
});
