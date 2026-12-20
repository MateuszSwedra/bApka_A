/**
 * Component tests — Users module (Controller + real UsersService).
 * K-03 pairWithPin success | K-04 generatePin
 *
 *   npm test -- users.component.spec.ts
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
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AccessControlService } from '../common/access-control.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { createPrismaMock, PrismaMock } from '../../test/helpers/prisma.mock';

describe('Component — Users module', () => {
  let controller: UsersController;
  let prisma: PrismaMock;

  beforeEach(async () => {
    prisma = createPrismaMock();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        UsersService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: NotificationsService,
          useValue: {
            formatUserName: jest.fn().mockReturnValue('Daniel'),
            notifyMood: jest.fn(),
            notifySos: jest.fn(),
          },
        },
        {
          provide: AccessControlService,
          useValue: {
            assertCanAccessUser: jest.fn().mockResolvedValue(undefined),
            assertCanAccessSchedule: jest.fn(),
            assertCanAccessInventory: jest.fn(),
          },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(UsersController);
  });

  describe('K-03 pairWithPin success', () => {
    it('pairs DEPENDENT and clears PIN', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'dep-1', role: 'DEPENDENT' });
      prisma.connection.findUnique.mockResolvedValue({
        id: 'c1',
        isPaired: false,
        pin: '654321',
      });
      prisma.connection.update.mockResolvedValue({
        id: 'c1',
        dependentId: 'dep-1',
        isPaired: true,
        pin: null,
      });

      const req = { user: { userId: 'dep-1' } };
      await controller.pairWithPin(req, '654321');

      expect(prisma.connection.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: {
          dependentId: 'dep-1',
          isPaired: true,
          pin: null,
        },
      });
    });
  });

  describe('K-04 generatePin', () => {
    it('clears unpaired connections and returns 6-digit pin', async () => {
      prisma.connection.create.mockImplementation(({ data }: { data: { pin: string } }) =>
        Promise.resolve({ pin: data.pin }),
      );

      const req = { user: { userId: 'care-1' } };
      const { pin } = await controller.generatePin(req);

      expect(prisma.connection.deleteMany).toHaveBeenCalledWith({
        where: { caretakerId: 'care-1', isPaired: false },
      });
      expect(pin).toMatch(/^\d{6}$/);
    });
  });
});
