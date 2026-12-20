/**
 * Contract tests R-06…R-10 — schedules / doses (HTTP + DTO).
 *
 *   npm test -- schedules.contract.spec.ts
 */

jest.mock('@prisma/client', () => ({
  Role: { DEPENDENT: 'DEPENDENT', CARETAKER: 'CARETAKER', HYBRID: 'HYBRID' },
  PrismaClient: class PrismaClient {},
}));
jest.mock('../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));
jest.mock('@nestjs/swagger', () => ({
  ApiTags: () => () => undefined,
  ApiBearerAuth: () => () => undefined,
  ApiOperation: () => () => undefined,
  ApiProperty: () => () => undefined,
  ApiPropertyOptional: () => () => undefined,
}));

import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  AUTH_HEADER,
  createSchedulesContractApp,
} from '../../test/helpers/contract-app';

describe('REST contract — schedules / doses', () => {
  let app: INestApplication;
  const schedulesService = {
    create: jest.fn(),
    markDose: jest.fn(),
    getDoseStats: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    getTodayDoseLogs: jest.fn(),
  };

  beforeAll(async () => {
    app = await createSchedulesContractApp(schedulesService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('R-06 POST /schedules/:userId bad time → 400', () => {
    it('rejects time outside HH:mm pattern', async () => {
      // DTO: /^\d{2}:\d{2}$/ — "8:00" / "25:99:00" nie przechodzą (sam "25:99" przechodzi regex).
      await request(app.getHttpServer())
        .post('/schedules/user-1')
        .set(AUTH_HEADER)
        .send({ time: '8:00', medication: 'Franek' })
        .expect(400);
      expect(schedulesService.create).not.toHaveBeenCalled();
    });
  });

  describe('R-07 POST /schedules/:userId valid → 201 + shape', () => {
    it('returns created schedule fields', async () => {
      schedulesService.create.mockResolvedValue({
        id: 'sched-1',
        time: '08:00',
        medication: 'Franek',
        dosage: '1',
      });

      const res = await request(app.getHttpServer())
        .post('/schedules/user-1')
        .set(AUTH_HEADER)
        .send({ time: '08:00', medication: 'Franek', dosage: '1' })
        .expect(201);

      expect(res.body).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          time: expect.any(String),
          medication: expect.any(String),
        }),
      );
    });
  });

  describe('R-08 PATCH markDose bad status → 400', () => {
    it('rejects status outside TAKEN|MISSED', async () => {
      await request(app.getHttpServer())
        .patch('/schedules/logs/sched-1/mark')
        .set(AUTH_HEADER)
        .send({ status: 'UNKNOWN' })
        .expect(400);
      expect(schedulesService.markDose).not.toHaveBeenCalled();
    });
  });

  describe('R-09 PATCH markDose TAKEN → 200 + shape', () => {
    it('returns dose log with status TAKEN', async () => {
      schedulesService.markDose.mockResolvedValue({
        id: 'log-1',
        status: 'TAKEN',
        takenAt: '2026-05-22T08:00:00.000Z',
      });

      const res = await request(app.getHttpServer())
        .patch('/schedules/logs/sched-1/mark')
        .set(AUTH_HEADER)
        .send({ status: 'TAKEN' })
        .expect(200);

      expect(res.body).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          status: 'TAKEN',
          takenAt: expect.any(String),
        }),
      );
    });
  });

  describe('R-10 GET stats without auth → 401', () => {
    // Query from/to nie mają DTO → brak stabilnego 400; kontrakt chronionej trasy.
    it('rejects missing Bearer on dose stats', async () => {
      await request(app.getHttpServer())
        .get('/schedules/user/user-1/stats')
        .query({ from: 'not-a-date', to: 'also-bad' })
        .expect(401);
      expect(schedulesService.getDoseStats).not.toHaveBeenCalled();
    });
  });
});
