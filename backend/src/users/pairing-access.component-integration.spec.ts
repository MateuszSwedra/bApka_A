/**
 * Component Integration — Users + Schedules + real AccessControl (Prisma mocked).
 * CI-01 generatePin → pairWithPin | CI-02 paired create schedule | CI-03 stranger Forbidden
 *
 * vs K: tu AccessControlService jest PRAWDZIWY (czyta mock connection), nie jest stubem.
 *
 *   npm test -- pairing-access.component-integration.spec.ts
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
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { SchedulesController } from '../schedules/schedules.controller';
import { SchedulesService } from '../schedules/schedules.service';
import { AccessControlService } from '../common/access-control.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { createPrismaMock, PrismaMock } from '../../test/helpers/prisma.mock';

describe('Component Integration — pairing + AccessControl', () => {
  let usersController: UsersController;
  let schedulesController: SchedulesController;
  let prisma: PrismaMock;

  const notifications = {
    formatUserName: jest.fn().mockReturnValue('Daniel'),
    notifyMood: jest.fn(),
    notifySos: jest.fn(),
    notifyDependentDataChanged: jest.fn(),
    formatMedName: jest.fn(),
    notifyDoseTaken: jest.fn(),
    notifyDoseMissed: jest.fn(),
    processInventoryAlerts: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = createPrismaMock();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController, SchedulesController],
      providers: [
        UsersService,
        SchedulesService,
        AccessControlService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: notifications },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    usersController = module.get(UsersController);
    schedulesController = module.get(SchedulesController);
  });

  describe('CI-01 generatePin → pairWithPin (shared mock state)', () => {
    it('pairs DEPENDENT after caretaker PIN on the same prisma mock', async () => {
      let stored: {
        id: string;
        caretakerId: string;
        pin: string | null;
        isPaired: boolean;
        dependentId?: string;
      } | null = null;

      prisma.connection.create.mockImplementation(
        ({ data }: { data: { caretakerId: string; pin: string; isPaired: boolean } }) => {
          stored = {
            id: 'conn-1',
            caretakerId: data.caretakerId,
            pin: data.pin,
            isPaired: data.isPaired,
          };
          return Promise.resolve(stored);
        },
      );
      prisma.connection.findUnique.mockImplementation(
        ({ where }: { where: { pin?: string } }) => {
          if (stored && where.pin && stored.pin === where.pin) {
            return Promise.resolve(stored);
          }
          return Promise.resolve(null);
        },
      );
      prisma.user.findUnique.mockResolvedValue({ id: 'dep-1', role: 'DEPENDENT' });
      prisma.connection.update.mockImplementation(
        ({ data }: { data: { dependentId: string; isPaired: boolean; pin: null } }) => {
          stored = { ...stored!, ...data };
          return Promise.resolve(stored);
        },
      );

      const { pin } = await usersController.generatePin({ user: { userId: 'care-1' } });
      expect(pin).toMatch(/^\d{6}$/);
      expect(prisma.connection.deleteMany).toHaveBeenCalledWith({
        where: { caretakerId: 'care-1', isPaired: false },
      });

      await usersController.pairWithPin({ user: { userId: 'dep-1' } }, pin);

      expect(prisma.connection.update).toHaveBeenCalledWith({
        where: { id: 'conn-1' },
        data: {
          dependentId: 'dep-1',
          isPaired: true,
          pin: null,
        },
      });
      expect(stored).toEqual(
        expect.objectContaining({
          dependentId: 'dep-1',
          isPaired: true,
          pin: null,
        }),
      );
    });
  });

  describe('CI-02 paired caretaker creates schedule (real AccessControl)', () => {
    it('allows create when connection.isPaired=true', async () => {
      prisma.connection.findFirst.mockResolvedValue({ id: 'conn-paired' });
      prisma.schedule.create.mockResolvedValue({
        id: 'sched-1',
        userId: 'dep-1',
        time: '08:00',
        medication: 'Franek',
      });

      const req = { user: { userId: 'care-1', email: 'c@t.pl', role: 'CARETAKER' } };
      const created = await schedulesController.create(req, 'dep-1', {
        time: '08:00',
        medication: 'Franek',
        dosage: '1',
      });

      expect(prisma.connection.findFirst).toHaveBeenCalledWith({
        where: {
          caretakerId: 'care-1',
          dependentId: 'dep-1',
          isPaired: true,
        },
        select: { id: true },
      });
      expect(prisma.schedule.create).toHaveBeenCalled();
      expect(notifications.notifyDependentDataChanged).toHaveBeenCalled();
      expect(created).toEqual(expect.objectContaining({ id: 'sched-1', time: '08:00' }));
    });
  });

  describe('CI-03 stranger create schedule Forbidden (real AccessControl)', () => {
    it('rejects when no paired connection — without stubbing Forbidden', async () => {
      prisma.connection.findFirst.mockResolvedValue(null);

      const req = { user: { userId: 'stranger', email: 's@t.pl', role: 'CARETAKER' } };
      await expect(
        schedulesController.create(req, 'dep-1', { time: '08:00', medication: 'Franek' }),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.schedule.create).not.toHaveBeenCalled();
    });
  });
});
