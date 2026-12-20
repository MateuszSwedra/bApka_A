/**
 * Component tests — Auth module (Controller + real AuthService, I/O mocked).
 * K-01 register OK | K-02 duplicate email
 *
 *   npm test -- auth.component.spec.ts
 */

jest.mock('@prisma/client', () => {
  class PrismaClientKnownRequestError extends Error {
    code: string;
    clientVersion: string;
    constructor(message: string, opts: { code: string; clientVersion: string }) {
      super(message);
      this.name = 'PrismaClientKnownRequestError';
      this.code = opts.code;
      this.clientVersion = opts.clientVersion;
    }
  }
  return {
    Role: { DEPENDENT: 'DEPENDENT', CARETAKER: 'CARETAKER', HYBRID: 'HYBRID' },
    PrismaClient: class PrismaClient {},
    Prisma: { PrismaClientKnownRequestError },
  };
});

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

import { BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthRateLimitGuard } from './auth-rate-limit.guard';
import { PrismaService } from '../prisma/prisma.service';
import { createPrismaMock, PrismaMock } from '../../test/helpers/prisma.mock';

function makePrismaP2002Error(): Error {
  const { Prisma } = jest.requireMock('@prisma/client') as {
    Prisma: {
      PrismaClientKnownRequestError: new (
        message: string,
        opts: { code: string; clientVersion: string },
      ) => Error;
    };
  };
  return new Prisma.PrismaClientKnownRequestError('dup', {
    code: 'P2002',
    clientVersion: 'test',
  });
}

describe('Component — Auth module', () => {
  let controller: AuthController;
  let prisma: PrismaMock;

  beforeEach(async () => {
    prisma = createPrismaMock();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: { sign: jest.fn().mockReturnValue('jwt-token') } },
      ],
    })
      .overrideGuard(AuthRateLimitGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(AuthController);
  });

  describe('K-01 register success', () => {
    it('creates user and returns access_token via controller+service', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({
        id: 'u1',
        email: 'new@test.pl',
        role: 'DEPENDENT',
        name: null,
        roleSelected: false,
      });

      const out = await controller.register({
        email: 'new@test.pl',
        password: 'secret1',
        role: 'DEPENDENT',
      });

      expect(out).toEqual(
        expect.objectContaining({
          access_token: 'jwt-token',
          user: expect.objectContaining({
            id: 'u1',
            email: 'new@test.pl',
            role: 'DEPENDENT',
          }),
        }),
      );
      expect(prisma.user.create).toHaveBeenCalled();
    });
  });

  describe('K-02 register duplicate email', () => {
    it('maps unique violation to BadRequestException', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      prisma.user.create.mockRejectedValue(makePrismaP2002Error());

      await expect(
        controller.register({
          email: 'dup@test.pl',
          password: 'secret1',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
