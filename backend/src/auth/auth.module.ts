import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { PrismaModule } from '../prisma/prisma.module';
import { JwtStrategy } from './jwt.strategy';
import { resolveJwtExpiresIn, resolveJwtSecret } from './jwt-secret';

@Module({
  imports: [
    PrismaModule,
    PassportModule,
    JwtModule.register({
      secret: resolveJwtSecret(),
      // Brak expiresIn = JWT bez exp (sesja nie wygasa). Inaczej np. 7d / 30d.
      signOptions: (() => {
        const expiresIn = resolveJwtExpiresIn();
        return expiresIn ? { expiresIn: expiresIn as any } : {};
      })(),
    }),
  ],
  providers: [AuthService, JwtStrategy],
  controllers: [AuthController],
  exports: [AuthService],
})
export class AuthModule {}

