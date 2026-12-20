/**
 * Component tests — Schedules module (Controller + real SchedulesService).
 * K-05 create OK | K-06 create Forbidden without access
 *
 *   npm test -- schedules.component.spec.ts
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

import { ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SchedulesController } from './schedules.controller';
import { SchedulesService } from './schedules.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AccessControlService } from '../common/access-control.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { createPrismaMock, PrismaMock } from '../../test/helpers/prisma.mock';

describe('Component — Schedules module', () => {
  let controller: SchedulesController;
  let prisma: PrismaMock;
  const access = {
    assertCanAccessUser: jest.fn(),
    assertCanAccessSchedule: jest.fn(),
    assertCanAccessInventory: jest.fn(),
  };
  const notifications = {
    notifyDependentDataChanged: jest.fn(),
    formatMedName: jest.fn(),
    formatUserName: jest.fn(),
    notifyDoseTaken: jest.fn(),
    notifyDoseMissed: jest.fn(),
    processInventoryAlerts: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = createPrismaMock();
    access.assertCanAccessUser.mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [SchedulesController],
      providers: [
        SchedulesService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: notifications },
        { provide: AccessControlService, useValue: access },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(SchedulesController);
  });

  describe('K-05 create schedule when access OK', () => {
    it('creates schedule and notifies data changed', async () => {
      prisma.schedule.create.mockResolvedValue({
        id: 'sched-1',
        userId: 'dep-1',
        time: '08:00',
        medication: 'Franek',
      });

      const req = { user: { userId: 'care-1', email: 'c@t.pl', role: 'CARETAKER' } };
      const created = await controller.create(req, 'dep-1', {
        time: '08:00',
        medication: 'Franek',
        dosage: '1',
      });

      expect(access.assertCanAccessUser).toHaveBeenCalledWith('care-1', 'dep-1');
      expect(prisma.schedule.create).toHaveBeenCalled();
      expect(notifications.notifyDependentDataChanged).toHaveBeenCalled();
      expect(created).toEqual(expect.objectContaining({ id: 'sched-1', time: '08:00' }));
    });
  });

  describe('K-06 create schedule without access', () => {
    it('propagates ForbiddenException from AccessControlService', async () => {
      access.assertCanAccessUser.mockRejectedValue(new ForbiddenException());

      const req = { user: { userId: 'stranger', email: 's@t.pl', role: 'CARETAKER' } };
      await expect(
        controller.create(req, 'dep-1', { time: '08:00', medication: 'Franek' }),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.schedule.create).not.toHaveBeenCalled();
    });
  });
});
