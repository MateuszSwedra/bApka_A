/**
 * Integration — PostgreSQL + stub usług zewnętrznych (3 testy).
 * PG-01 PIN pair → Connection | PG-02 stranger 403 | PG-03 SOS + notifySos stub
 *
 *   npm run test:e2e:live -- postgres.integration-spec.ts
 */

import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { closeLiveApp, createLiveApp, LiveApp, notificationsMock } from './helpers/app';
import { closeDbPool, dbQuery, resetDatabase } from './helpers/db';
import { authHeader, registerUser } from './helpers/auth';

describe('Integration — PostgreSQL (PG-01…PG-03)', () => {
  let live: LiveApp;
  let app: INestApplication<App>;

  beforeAll(async () => {
    live = await createLiveApp();
    app = live.app;
  });

  afterAll(async () => {
    await closeLiveApp(live);
    await closeDbPool();
  });

  beforeEach(async () => {
    await resetDatabase();
    jest.clearAllMocks();
  });

  describe('PG-01 generatePin → pairWithPin persists Connection', () => {
    it('writes unpaired PIN then pairs dependent and clears pin', async () => {
      const caretaker = await registerUser(app, {
        email: 'pg01.care@test.pl',
        role: 'CARETAKER',
      });
      const dependent = await registerUser(app, {
        email: 'pg01.dep@test.pl',
        role: 'DEPENDENT',
      });

      const pinRes = await request(app.getHttpServer())
        .post('/users/generate-pin')
        .set(authHeader(caretaker.accessToken))
        .expect(201);

      const pin = pinRes.body.pin as string;
      expect(pin).toMatch(/^\d{6}$/);

      const before = await dbQuery<{
        pin: string | null;
        isPaired: boolean;
        dependentId: string | null;
      }>('SELECT pin, "isPaired", "dependentId" FROM "Connection" WHERE "caretakerId" = $1', [
        caretaker.userId,
      ]);
      expect(before).toHaveLength(1);
      expect(before[0].pin).toBe(pin);
      expect(before[0].isPaired).toBe(false);

      await request(app.getHttpServer())
        .post('/users/pair-with-pin')
        .set(authHeader(dependent.accessToken))
        .send({ pin })
        .expect(201);

      const after = await dbQuery<{
        pin: string | null;
        isPaired: boolean;
        dependentId: string | null;
      }>('SELECT pin, "isPaired", "dependentId" FROM "Connection" WHERE "caretakerId" = $1', [
        caretaker.userId,
      ]);
      expect(after[0].isPaired).toBe(true);
      expect(after[0].dependentId).toBe(dependent.userId);
      expect(after[0].pin).toBeNull();
    });
  });

  describe('PG-02 stranger cannot create schedule — no DB row', () => {
    it('returns 403 and leaves Schedule empty', async () => {
      const stranger = await registerUser(app, {
        email: 'pg02.stranger@test.pl',
        role: 'CARETAKER',
      });
      const dependent = await registerUser(app, {
        email: 'pg02.dep@test.pl',
        role: 'DEPENDENT',
      });

      await request(app.getHttpServer())
        .post(`/schedules/${dependent.userId}`)
        .set(authHeader(stranger.accessToken))
        .send({ time: '08:00', medication: 'Franek', dosage: '1' })
        .expect(403);

      const rows = await dbQuery<{ count: string }>(
        'SELECT COUNT(*)::text AS count FROM "Schedule"',
      );
      expect(rows[0].count).toBe('0');
    });
  });

  describe('PG-03 SOS writes SosLog and calls notifySos stub', () => {
    it('persists event and hits external-service stub', async () => {
      const dependent = await registerUser(app, {
        email: 'pg03.dep@test.pl',
        role: 'DEPENDENT',
      });

      const res = await request(app.getHttpServer())
        .post('/users/me/sos')
        .set(authHeader(dependent.accessToken))
        .send({ note: 'pg sos' })
        .expect(201);

      const rows = await dbQuery<{ id: string; userId: string; note: string | null }>(
        'SELECT id, "userId", note FROM "SosLog" WHERE id = $1',
        [res.body.id],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].userId).toBe(dependent.userId);
      expect(rows[0].note).toBe('pg sos');
      expect(notificationsMock.notifySos).toHaveBeenCalledWith(
        dependent.userId,
        expect.any(String),
        'pg sos',
      );
    });
  });
});
