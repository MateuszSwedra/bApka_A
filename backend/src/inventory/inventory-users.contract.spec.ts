/**
 * Contract tests R-11…R-15 — inventory DTO + users body validation.
 *
 *   npm test -- inventory-users.contract.spec.ts
 */

jest.mock('@prisma/client', () => ({
  Role: {
    DEPENDENT: 'DEPENDENT',
    CARETAKER: 'CARETAKER',
    HYBRID: 'HYBRID',
  },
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

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import { UsersController } from '../users/users.controller';
import { UsersService } from '../users/users.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AccessControlService } from '../common/access-control.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { createPrismaMock } from '../../test/helpers/prisma.mock';
import {
  AUTH_HEADER,
  ContractJwtGuard,
} from '../../test/helpers/contract-app';

describe('REST contract — inventory / users', () => {
  let app: INestApplication;
  const inventoryService = {
    create: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    calculateDepletion: jest.fn(),
  };
  const prisma = createPrismaMock();
  const notifications = {
    formatUserName: jest.fn().mockReturnValue('Daniel'),
    notifyMood: jest.fn(),
    notifySos: jest.fn(),
  };
  const access = {
    assertCanAccessUser: jest.fn().mockResolvedValue(undefined),
    assertCanAccessSchedule: jest.fn(),
    assertCanAccessInventory: jest.fn(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [UsersController, InventoryController],
      providers: [
        UsersService,
        { provide: InventoryService, useValue: inventoryService },
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: notifications },
        { provide: AccessControlService, useValue: access },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useClass(ContractJwtGuard)
      .compile();

    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: false,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('R-11 POST /inventory/:userId invalid → 400', () => {
    it('rejects missing name', async () => {
      await request(app.getHttpServer())
        .post('/inventory/user-1')
        .set(AUTH_HEADER)
        .send({ totalPills: 10 })
        .expect(400);
      expect(inventoryService.create).not.toHaveBeenCalled();
    });

    it('rejects negative totalPills', async () => {
      await request(app.getHttpServer())
        .post('/inventory/user-1')
        .set(AUTH_HEADER)
        .send({ name: 'Franek', totalPills: -1 })
        .expect(400);
      expect(inventoryService.create).not.toHaveBeenCalled();
    });
  });

  describe('R-12 POST /inventory/:userId valid → 201 + shape', () => {
    it('returns inventory resource fields', async () => {
      inventoryService.create.mockResolvedValue({
        id: 'inv-1',
        name: 'Franek',
        currentPills: 10,
        totalPills: 10,
      });

      const res = await request(app.getHttpServer())
        .post('/inventory/user-1')
        .set(AUTH_HEADER)
        .send({ name: 'Franek', totalPills: 10, currentPills: 10 })
        .expect(201);

      expect(res.body).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          name: expect.any(String),
          currentPills: expect.any(Number),
          totalPills: expect.any(Number),
        }),
      );
    });
  });

  describe('R-13 PATCH /users/me/mood invalid → 400', () => {
    it('rejects mood outside happy|neutral|sad', async () => {
      await request(app.getHttpServer())
        .patch('/users/me/mood')
        .set(AUTH_HEADER)
        .send({ mood: 'angry' })
        .expect(400);
    });
  });

  describe('R-14 PATCH /users/me/name invalid length → 400', () => {
    it('rejects too short name', async () => {
      await request(app.getHttpServer())
        .patch('/users/me/name')
        .set(AUTH_HEADER)
        .send({ name: 'A' })
        .expect(400);
    });
  });

  describe('R-15 PATCH /users/me/fcm-token empty → 400', () => {
    it('rejects empty fcmToken', async () => {
      await request(app.getHttpServer())
        .patch('/users/me/fcm-token')
        .set(AUTH_HEADER)
        .send({ fcmToken: '' })
        .expect(400);
    });
  });
});
