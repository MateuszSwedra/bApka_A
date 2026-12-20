/**
 * E2E kompleksowe (2 testy) — pełny AppModule + Postgres e2e; push/cron zaślepione.
 * E-01 ścieżka opieki | E-02 odmowa bez pairingu
 *
 * vs PG: tu scenariusz użytkownika (wiele kroków HTTP), nie pojedynczy SELECT.
 *
 *   npm run test:e2e:live -- care.e2e-spec.ts
 */

import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { closeLiveApp, createLiveApp, LiveApp } from './helpers/app';
import { closeDbPool, resetDatabase } from './helpers/db';
import { authHeader, localHmNow, registerUser } from './helpers/auth';

describe('E2E — care flow (E-01…E-02)', () => {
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
  });

  describe('E-01 caretaker + senior care path', () => {
    it('pairs, meds, schedule, dose TAKEN, SOS visible to caretaker', async () => {
      const caretaker = await registerUser(app, {
        email: 'e01.care@test.pl',
        role: 'CARETAKER',
      });
      const dependent = await registerUser(app, {
        email: 'e01.dep@test.pl',
        role: 'DEPENDENT',
      });

      const pinRes = await request(app.getHttpServer())
        .post('/users/generate-pin')
        .set(authHeader(caretaker.accessToken))
        .expect(201);
      const pin = pinRes.body.pin as string;
      expect(pin).toMatch(/^\d{6}$/);

      await request(app.getHttpServer())
        .post('/users/pair-with-pin')
        .set(authHeader(dependent.accessToken))
        .send({ pin })
        .expect(201);

      const invRes = await request(app.getHttpServer())
        .post(`/inventory/${dependent.userId}`)
        .set(authHeader(caretaker.accessToken))
        .send({
          name: 'Franek',
          type: 'MEDICATION',
          totalPills: 30,
          pillsPerDose: 1,
        })
        .expect(201);
      const inventoryId = invRes.body.id as string;

      const time = localHmNow();
      const schedRes = await request(app.getHttpServer())
        .post(`/schedules/${dependent.userId}`)
        .set(authHeader(caretaker.accessToken))
        .send({
          inventoryId,
          medication: 'Franek',
          time,
          dosage: '1',
          type: 'DAILY',
        })
        .expect(201);
      const scheduleId = schedRes.body.id as string;

      const listRes = await request(app.getHttpServer())
        .get(`/schedules/user/${dependent.userId}`)
        .set(authHeader(caretaker.accessToken))
        .expect(200);
      expect(listRes.body).toHaveLength(1);
      expect(listRes.body[0].id).toBe(scheduleId);

      const markRes = await request(app.getHttpServer())
        .patch(`/schedules/logs/${scheduleId}/mark`)
        .set(authHeader(dependent.accessToken))
        .send({ status: 'TAKEN' })
        .expect(200);
      expect(['TAKEN', 'LATE']).toContain(markRes.body.status);

      const sosRes = await request(app.getHttpServer())
        .post('/users/me/sos')
        .set(authHeader(dependent.accessToken))
        .send({ note: 'e2e sos' })
        .expect(201);
      expect(sosRes.body.userId).toBe(dependent.userId);

      const sosList = await request(app.getHttpServer())
        .get(`/users/${dependent.userId}/sos`)
        .set(authHeader(caretaker.accessToken))
        .expect(200);
      expect(sosList.body.length).toBeGreaterThanOrEqual(1);
      expect(sosList.body[0].note).toBe('e2e sos');
    });
  });

  describe('E-02 unpaired caretaker forbidden', () => {
    it('rejects schedule create for foreign dependent with 403', async () => {
      const stranger = await registerUser(app, {
        email: 'e02.stranger@test.pl',
        role: 'CARETAKER',
      });
      const dependent = await registerUser(app, {
        email: 'e02.dep@test.pl',
        role: 'DEPENDENT',
      });

      await request(app.getHttpServer())
        .post(`/schedules/${dependent.userId}`)
        .set(authHeader(stranger.accessToken))
        .send({ time: '08:00', medication: 'Franek', dosage: '1' })
        .expect(403);
    });
  });
});
