import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ENV } from '../../config/config.module';
import type { Env } from '../../config/env';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CookieSesion } from './cookie-sesion';
import { CorreoCuentaService } from './correo-cuenta.service';
import { JwtGuard } from './jwt.guard';
import { OAuthService } from './oauth.service';

/** Global: JwtGuard y AuthService se usan desde los demás módulos. */
@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({
        secret: env.JWT_ACCESS_SECRET,
        signOptions: { expiresIn: env.JWT_ACCESS_TTL_SEG, algorithm: 'HS256', issuer: 'electricos-sec' },
        verifyOptions: { algorithms: ['HS256'], issuer: 'electricos-sec' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtGuard, CookieSesion, CorreoCuentaService, OAuthService],
  exports: [AuthService, JwtGuard, CookieSesion, CorreoCuentaService, JwtModule],
})
export class AuthModule {}
