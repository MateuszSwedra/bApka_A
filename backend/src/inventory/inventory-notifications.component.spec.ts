/**
 * Component tests — Inventory + Notifications modules.
 * K-07 inventory create | K-08 notifySos to paired
 *
 *   npm test -- inventory-notifications.component.spec.ts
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
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import { NotificationsService } from '../notifications/notifications.service';
import { FirebaseSosService } from '../notifications/firebase-sos.service';
import { PrismaService } from '../prisma/prisma.service';
import { AccessControlService } from '../common/access-control.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { createPrismaMock, PrismaMock } from '../../test/helpers/prisma.mock';

const EXPO_TOKEN = 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]';

describe('Component — Inventory module', () => {
  let controller: InventoryController;
  let prisma: PrismaMock;
  const access = {
    assertCanAccessUser: jest.fn().mockResolvedValue(undefined),
    assertCanAccessSchedule: jest.fn(),
    assertCanAccessInventory: jest.fn(),
  };
  const notifications = {
    notifyDependentDataChanged: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = createPrismaMock();
    access.assertCanAccessUser.mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [InventoryController],
      providers: [
        InventoryService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: notifications },
        { provide: AccessControlService, useValue: access },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(InventoryController);
  });

  describe('K-07 create inventory item', () => {
    it('creates item when access OK and notifies data changed', async () => {
      prisma.inventory.create.mockResolvedValue({
        id: 'inv-1',
        name: 'Franek',
        currentPills: 10,
        totalPills: 10,
      });

      const req = { user: { userId: 'dep-1', email: 'd@t.pl', role: 'DEPENDENT' } };
      const created = await controller.create(req, 'dep-1', {
        name: 'Franek',
        totalPills: 10,
      });

      expect(access.assertCanAccessUser).toHaveBeenCalledWith('dep-1', 'dep-1');
      expect(prisma.inventory.create).toHaveBeenCalled();
      expect(notifications.notifyDependentDataChanged).toHaveBeenCalled();
      expect(created).toEqual(
        expect.objectContaining({ id: 'inv-1', name: 'Franek', totalPills: 10 }),
      );
    });
  });
});

describe('Component — Notifications module', () => {
  let service: NotificationsService;
  let prisma: PrismaMock;
  const firebaseSos = {
    isEnabled: jest.fn().mockReturnValue(false),
    sendSosAlarm: jest.fn().mockResolvedValue({ sent: false }),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = createPrismaMock();
    firebaseSos.isEnabled.mockReturnValue(false);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: PrismaService, useValue: prisma },
        { provide: FirebaseSosService, useValue: firebaseSos },
      ],
    }).compile();

    service = module.get(NotificationsService);
  });

  describe('K-08 notifySos to paired caretakers', () => {
    it('sends Expo push to paired caretaker token', async () => {
      const sendSpy = jest.spyOn(service, 'sendToTokens').mockResolvedValue();
      prisma.connection.findMany.mockResolvedValue([
        {
          caretaker: {
            id: 'care-1',
            fcmToken: EXPO_TOKEN,
            nativePushToken: null,
          },
        },
      ]);

      await service.notifySos('dep-1', 'Daniel');

      expect(prisma.connection.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { dependentId: 'dep-1', isPaired: true },
        }),
      );
      expect(sendSpy).toHaveBeenCalledWith(
        [EXPO_TOKEN],
        expect.objectContaining({ title: 'SOS!' }),
      );
      sendSpy.mockRestore();
    });
  });
});
