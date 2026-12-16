import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

import type { AuthenticatedUser } from '../../common/auth/authenticated-user';
import type { Environment } from '../../config/environment';
import { PrismaService } from '../../prisma/prisma-service';
import { ACCESS_AUDIENCE } from './auth-service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService<Environment, true>,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: config.getOrThrow('JWT_ACCESS_SECRET', { infer: true }),
      algorithms: ['HS256'],
      issuer: 'careflow',
      audience: ACCESS_AUDIENCE,
    });
  }

  async validate(payload: {
    sub?: unknown;
    typ?: unknown;
    sid?: unknown;
  }): Promise<AuthenticatedUser> {
    if (
      payload?.typ !== 'access' ||
      typeof payload.sub !== 'string' ||
      typeof payload.sid !== 'string'
    ) {
      throw new UnauthorizedException();
    }
    const session = await this.prisma.refreshToken.findFirst({
      where: {
        id: payload.sid,
        userId: payload.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        user: { isActive: true },
      },
      select: { user: { select: { id: true, role: true } } },
    });
    if (!session) throw new UnauthorizedException();
    return session.user;
  }
}
