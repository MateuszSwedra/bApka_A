/**
 * Load / wydajność — opóźnienia krytycznej ścieżki SOS.
 * S-01: wiele równoległych POST /users/me/sos na API z limitami ≈ Render Free
 *
 *   npm run test:load:sos
 */

import * as fs from 'fs';
import * as path from 'path';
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
const CONCURRENCY = Number(process.env.LOAD_SOS_CONCURRENCY || 40);
const TOTAL_REQUESTS = Number(process.env.LOAD_SOS_REQUESTS || 200);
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

describe('Load — SOS latency (S-01)', () => {
  beforeAll(async () => {
    await waitForApi(BASE_URL);
  }, 180000);

  afterAll(async () => {
    await closeDbPool();
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  describe('S-01 concurrent SOS under limited API', () => {
    it('keeps low error rate and records SosLog for parallel SOS posts', async () => {
      const dependent = await registerUser(BASE_URL, {
        email: 'sos.load@test.pl',
        role: 'DEPENDENT',
      });

      const headers = authHeader(dependent.accessToken);
      const wallStart = Date.now();

      const samples: LoadSample[] = await runConcurrent(
        TOTAL_REQUESTS,
        CONCURRENCY,
        async (i) => {
          const t0 = Date.now();
          const res = await request(BASE_URL)
            .post('/users/me/sos')
            .set(headers)
            .send({});
          return {
            ok: res.status === 201 && !!res.body?.id,
            status: res.status,
            ms: Date.now() - t0,
          };
        },
      );

      const sosCount = await dbQuery<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM "SosLog" WHERE "userId" = $1`,
        [dependent.userId],
      );

      const report = buildLoadReport({
        id: 'S-01',
        label: `POST /users/me/sos — ${TOTAL_REQUESTS} req, concurrency ${CONCURRENCY} (API 0.5 CPU / 512MB)`,
        concurrency: CONCURRENCY,
        samples,
        dbVolume: {
          sosLogs: Number(sosCount[0].count),
          expectedSos: TOTAL_REQUESTS,
        },
        wallClockMs: Date.now() - wallStart,
        environment: { ...RENDER_FREE_LIKE_LIMITS, baseUrl: BASE_URL },
      });
      writeReport(report);

      expect(report.errorRate).toBeLessThanOrEqual(MAX_ERROR_RATE);
      expect(report.latencyMs.p95).toBeLessThanOrEqual(NFR_TIME_LIMITS.s01.p95Ms);
      expect(report.wallClockMs).toBeLessThanOrEqual(NFR_TIME_LIMITS.s01.wallMs);
      expect(Number(sosCount[0].count)).toBe(TOTAL_REQUESTS);
      expect(report.successCount).toBe(TOTAL_REQUESTS);
    }, NFR_TIME_LIMITS.s01.jestMs);
  });
});
