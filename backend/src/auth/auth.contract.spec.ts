/**
 * Contract tests R-01…R-05 — auth + 401 na chronionej trasie.
 * HTTP status + kształt JSON; serwisy zmockowane.
 *
 *   npm test -- auth.contract.spec.ts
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
  createAuthContractApp,
  createUsersInventoryContractApp,
} from '../../test/helpers/contract-app';

describe('REST contract — auth / credentials', () => {
  let app: INestApplication;
  const authService = {
    validateUser: jest.fn(),
    login: jest.fn(),
    register: jest.fn(),
    loginWithGoogle: jest.fn(),
  };

  beforeAll(async () => {
    app = await createAuthContractApp(authService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('R-01 POST /auth/login invalid body → 400', () => {
    it('rejects empty body without access_token', async () => {
      const res = await request(app.getHttpServer()).post('/auth/login').send({}).expect(400);

      expect(res.body).toEqual(
        expect.objectContaining({
          statusCode: 400,
        }),
      );
      expect(res.body.access_token).toBeUndefined();
      expect(authService.validateUser).not.toHaveBeenCalled();
    });
  });

  describe('R-02 POST /auth/register valid → 201 + shape', () => {
    it('returns access_token and user fields', async () => {
      authService.register.mockResolvedValue({
        access_token: 'jwt-test',
        user: {
          id: 'u1',
          email: 'new@test.pl',
          role: 'DEPENDENT',
          name: null,
          roleSelected: false,
        },
      });

      const res = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: 'new@test.pl',
          password: 'secret1',
          role: 'DEPENDENT',
        })
        .expect(201);

      expect(res.body).toEqual(
        expect.objectContaining({
          access_token: expect.any(String),
          user: expect.objectContaining({
            id: expect.any(String),
            email: expect.any(String),
            role: expect.any(String),
          }),
        }),
      );
    });
  });

  describe('R-03 POST /auth/register bad role / short password → 400', () => {
    it('rejects role outside enum', async () => {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: 'x@test.pl',
          password: 'secret1',
          role: 'ADMIN',
        })
        .expect(400);
      expect(authService.register).not.toHaveBeenCalled();
    });

    it('rejects password shorter than 6', async () => {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: 'x@test.pl',
          password: '123',
          role: 'DEPENDENT',
        })
        .expect(400);
      expect(authService.register).not.toHaveBeenCalled();
    });
  });

  describe('R-04 POST /auth/google empty idToken → 400', () => {
    it('rejects empty idToken', async () => {
      await request(app.getHttpServer())
        .post('/auth/google')
        .send({ idToken: '' })
        .expect(400);
      expect(authService.loginWithGoogle).not.toHaveBeenCalled();
    });
  });
});

describe('REST contract — R-05 protected route without Bearer → 401', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createUsersInventoryContractApp(
      { getProfile: jest.fn() },
      { create: jest.fn() },
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /users/me without Authorization → 401', async () => {
    await request(app.getHttpServer()).get('/users/me').expect(401);
  });

  it('GET /users/me with bad prefix → 401', async () => {
    await request(app.getHttpServer())
      .get('/users/me')
      .set({ Authorization: 'Token abc' })
      .expect(401);
  });
});
