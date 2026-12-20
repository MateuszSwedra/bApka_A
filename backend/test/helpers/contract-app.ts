import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  Injectable,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from '../../src/auth/auth.controller';
import { AuthService } from '../../src/auth/auth.service';
import { AuthRateLimitGuard } from '../../src/auth/auth-rate-limit.guard';
import { JwtAuthGuard } from '../../src/auth/jwt-auth.guard';
import { SchedulesController } from '../../src/schedules/schedules.controller';
import { SchedulesService } from '../../src/schedules/schedules.service';
import { InventoryController } from '../../src/inventory/inventory.controller';
import { InventoryService } from '../../src/inventory/inventory.service';
import { UsersController } from '../../src/users/users.controller';
import { UsersService } from '../../src/users/users.service';

/** Minimalny guard: bez Bearer → 401; z Bearer → req.user. */
@Injectable()
export class ContractJwtGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{
      headers?: { authorization?: string };
      user?: { userId: string; email: string; role: string };
    }>();
    const auth = req.headers?.authorization;
    if (typeof auth !== 'string' || !auth.startsWith('Bearer ') || auth.length < 12) {
      throw new UnauthorizedException();
    }
    req.user = { userId: 'user-1', email: 'u@test.pl', role: 'DEPENDENT' };
    return true;
  }
}

function withValidation(app: INestApplication): INestApplication {
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  return app;
}

export async function createAuthContractApp(authService: object): Promise<INestApplication> {
  const module: TestingModule = await Test.createTestingModule({
    controllers: [AuthController],
    providers: [{ provide: AuthService, useValue: authService }],
  })
    .overrideGuard(AuthRateLimitGuard)
    .useValue({ canActivate: () => true })
    .compile();

  const app = withValidation(module.createNestApplication());
  await app.init();
  return app;
}

export async function createSchedulesContractApp(
  schedulesService: object,
): Promise<INestApplication> {
  const module: TestingModule = await Test.createTestingModule({
    controllers: [SchedulesController],
    providers: [{ provide: SchedulesService, useValue: schedulesService }],
  })
    .overrideGuard(JwtAuthGuard)
    .useClass(ContractJwtGuard)
    .compile();

  const app = withValidation(module.createNestApplication());
  await app.init();
  return app;
}

export async function createUsersInventoryContractApp(
  usersService: object,
  inventoryService: object,
): Promise<INestApplication> {
  const module: TestingModule = await Test.createTestingModule({
    controllers: [UsersController, InventoryController],
    providers: [
      { provide: UsersService, useValue: usersService },
      { provide: InventoryService, useValue: inventoryService },
    ],
  })
    .overrideGuard(JwtAuthGuard)
    .useClass(ContractJwtGuard)
    .compile();

  const app = withValidation(module.createNestApplication());
  await app.init();
  return app;
}

export const AUTH_HEADER = { Authorization: 'Bearer test-token-1' };
