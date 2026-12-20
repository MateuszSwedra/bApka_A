/**
 * Component Integration — Inventory / SOS / markDose across modules (Prisma mocked).
 * CI-04 inventory + real AccessControl | CI-05 Users SOS → Notifications
 * CI-06 markDose TAKEN depletes stock once (idempotent second call)
 *
 * vs K: prawdziwy AccessControl / prawdziwy NotificationsService (push stubowany spy).
 *
 *   npm test -- dose-inventory.component-integration.spec.ts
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

import { Test, TestingModule } from '@nestjs/testing';
import { InventoryController } from '../inventory/inventory.controller';
import { InventoryService } from '../inventory/inventory.service';
import { UsersController } from '../users/users.controller';
import { UsersService } from '../users/users.service';
import { SchedulesController } from './schedules.controller';
import { SchedulesService } from './schedules.service';
import { AccessControlService } from '../common/access-control.service';
import { NotificationsService } from '../notifications/notifications.service';
import { FirebaseSosService } from '../notifications/firebase-sos.service';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { createPrismaMock, PrismaMock } from '../../test/helpers/prisma.mock';
import { scheduledAtOnLocalDay } from '../common/app-timezone';

const EXPO_TOKEN = 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]';

describe('Component Integration — inventory / SOS / markDose', () => {
  let inventoryController: InventoryController;
  let usersController: UsersController;
  let schedulesController: SchedulesController;
  let notifications: NotificationsService;
  let prisma: PrismaMock;

  const firebaseSos = {
    isEnabled: jest.fn().mockReturnValue(false),
    sendSosAlarm: jest.fn().mockResolvedValue({ sent: false }),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.useRealTimers();
    prisma = createPrismaMock();
    firebaseSos.isEnabled.mockReturnValue(false);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [InventoryController, UsersController, SchedulesController],
      providers: [
        InventoryService,
        UsersService,
        SchedulesService,
        AccessControlService,
        NotificationsService,
        { provide: PrismaService, useValue: prisma },
        { provide: FirebaseSosService, useValue: firebaseSos },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    inventoryController = module.get(InventoryController);
    usersController = module.get(UsersController);
    schedulesController = module.get(SchedulesController);
    notifications = module.get(NotificationsService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('CI-04 create inventory with real AccessControl', () => {
    it('self access creates item and notifies data_changed', async () => {
      const notifySpy = jest
        .spyOn(notifications, 'notifyDependentDataChanged')
        .mockResolvedValue(undefined);

      prisma.inventory.create.mockResolvedValue({
        id: 'inv-1',
        name: 'Franek',
        currentPills: 10,
        totalPills: 10,
      });

      const req = { user: { userId: 'dep-1', email: 'd@t.pl', role: 'DEPENDENT' } };
      const created = await inventoryController.create(req, 'dep-1', {
        name: 'Franek',
        totalPills: 10,
      });

      // self: AccessControl nie woła connection
      expect(prisma.connection.findFirst).not.toHaveBeenCalled();
      expect(prisma.inventory.create).toHaveBeenCalled();
      expect(notifySpy).toHaveBeenCalled();
      expect(created).toEqual(
        expect.objectContaining({ id: 'inv-1', name: 'Franek', totalPills: 10 }),
      );
      notifySpy.mockRestore();
    });

    it('paired caretaker creates via real AccessControl connection check', async () => {
      const notifySpy = jest
        .spyOn(notifications, 'notifyDependentDataChanged')
        .mockResolvedValue(undefined);
      prisma.connection.findFirst.mockResolvedValue({ id: 'conn-1' });
      prisma.inventory.create.mockResolvedValue({
        id: 'inv-2',
        name: 'Franek',
        totalPills: 20,
      });

      const req = { user: { userId: 'care-1', email: 'c@t.pl', role: 'CARETAKER' } };
      await inventoryController.create(req, 'dep-1', { name: 'Franek', totalPills: 20 });

      expect(prisma.connection.findFirst).toHaveBeenCalledWith({
        where: {
          caretakerId: 'care-1',
          dependentId: 'dep-1',
          isPaired: true,
        },
        select: { id: true },
      });
      expect(prisma.inventory.create).toHaveBeenCalled();
      notifySpy.mockRestore();
    });
  });

  describe('CI-05 Users createSos → real NotificationsService', () => {
    it('writes sosLog and pushes Expo only to paired caretaker', async () => {
      const sendSpy = jest.spyOn(notifications, 'sendToTokens').mockResolvedValue();

      prisma.user.findUnique.mockResolvedValue({
        id: 'dep-1',
        name: 'Daniel',
        email: 'daniel@test.pl',
      });
      prisma.sosLog.create.mockResolvedValue({ id: 'sos-1', userId: 'dep-1' });
      prisma.connection.findMany.mockResolvedValue([
        {
          caretaker: {
            id: 'care-1',
            fcmToken: EXPO_TOKEN,
            nativePushToken: null,
          },
        },
      ]);

      const req = { user: { userId: 'dep-1' } };
      const log = await usersController.createSos(req, 'pomoc');

      expect(prisma.sosLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 'dep-1',
          note: 'pomoc',
          source: 'APP_SENIOR',
        }),
      });
      expect(prisma.connection.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { dependentId: 'dep-1', isPaired: true },
        }),
      );
      expect(sendSpy).toHaveBeenCalledWith(
        [EXPO_TOKEN],
        expect.objectContaining({ title: 'SOS!' }),
      );
      expect(log).toEqual(expect.objectContaining({ id: 'sos-1' }));
      sendSpy.mockRestore();
    });
  });

  describe('CI-06 markDose TAKEN depletes inventory once', () => {
    function mockScheduleForAccessAndMark(inventoryId: string) {
      prisma.schedule.findUnique.mockImplementation(
        (args: { include?: unknown; select?: { userId?: boolean; inventoryId?: boolean } }) => {
          if (args?.include) {
            return Promise.resolve({
              id: 'sched-1',
              userId: 'dep-1',
              inventoryId,
              time: '14:00',
              user: { id: 'dep-1', name: 'Daniel', email: 'daniel@test.pl' },
              inventory: { name: 'Franek', type: 'MEDICATION' },
            });
          }
          if (args?.select?.inventoryId) {
            return Promise.resolve({ inventoryId });
          }
          // AccessControl.assertCanAccessSchedule — select userId
          return Promise.resolve({ userId: 'dep-1' });
        },
      );
    }

    it('first PENDING→TAKEN decrements pills; second TAKEN does not', async () => {
      const scheduled = scheduledAtOnLocalDay('14:00');
      jest.useFakeTimers();
      jest.setSystemTime(scheduled);

      const sendSpy = jest.spyOn(notifications, 'sendToTokens').mockResolvedValue();
      const alertSpy = jest
        .spyOn(notifications, 'processInventoryAlerts')
        .mockResolvedValue(undefined);

      // self access — AccessControl short-circuits without connection
      mockScheduleForAccessAndMark('inv-1');
      prisma.doseLog.findFirst.mockResolvedValue({
        id: 'log-1',
        scheduledAt: scheduled,
        status: 'PENDING',
      });
      prisma.inventory.findUnique.mockResolvedValue({
        currentPills: 10,
        totalPills: 10,
        pillsPerDose: 2,
        type: 'MEDICATION',
      });
      prisma.doseLog.update.mockResolvedValue({ id: 'log-1', status: 'TAKEN' });
      prisma.inventory.update.mockResolvedValue({ id: 'inv-1', currentPills: 8 });
      prisma.connection.findMany.mockResolvedValue([]);

      const req = { user: { userId: 'dep-1', email: 'd@t.pl', role: 'DEPENDENT' } };
      await schedulesController.markDose(req, 'sched-1', { status: 'TAKEN' });

      expect(prisma.inventory.update).toHaveBeenCalledWith({
        where: { id: 'inv-1' },
        data: { currentPills: 8 },
      });
      expect(alertSpy).toHaveBeenCalledWith('inv-1');

      // second confirmation — already TAKEN
      prisma.inventory.update.mockClear();
      alertSpy.mockClear();
      prisma.doseLog.findFirst.mockResolvedValue({
        id: 'log-1',
        scheduledAt: scheduled,
        status: 'TAKEN',
      });
      prisma.doseLog.update.mockResolvedValue({ id: 'log-1', status: 'TAKEN' });

      await schedulesController.markDose(req, 'sched-1', { status: 'TAKEN' });

      expect(prisma.inventory.update).not.toHaveBeenCalled();
      expect(alertSpy).not.toHaveBeenCalled();

      sendSpy.mockRestore();
      alertSpy.mockRestore();
    });
  });
});
