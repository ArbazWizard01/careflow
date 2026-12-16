import { createHash, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcrypt';

import { PublicHttpException } from '../../common/filters/http-exception-filter';
import { durationSeconds, type Environment } from '../../config/environment';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma-service';
import type { LoginDto, RegisterDto } from './auth-dto';

export const SESSION_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  phone: true,
  avatarUrl: true,
} satisfies Prisma.UserSelect;

const ISSUER = 'careflow';
export const ACCESS_AUDIENCE = 'careflow-api';
const REFRESH_AUDIENCE = 'careflow-refresh';
const DUMMY_HASH =
  '$2b$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW';
function digest(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export async function hashPassword(password: string) {
  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw new PublicHttpException(
      'Passwords must be at most 72 UTF-8 bytes.',
      400,
    );
  }
  return hash(password, 12);
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  async register(input: RegisterDto) {
    const passwordHash = await hashPassword(input.password);
    const userId = randomUUID();
    const { session, record } = await this.prepareSession(userId);
    const user = await this.prisma.user.create({
      data: {
        id: userId,
        name: input.name,
        email: input.email,
        passwordHash,
        role: 'PATIENT',
        patientProfile: { create: {} },
        refreshTokens: { create: record },
      },
      select: SESSION_USER_SELECT,
    });
    return { user, ...session };
  }

  async login(input: LoginDto) {
    const candidate = await this.prisma.user.findUnique({
      where: { email: input.email },
      select: { ...SESSION_USER_SELECT, isActive: true, passwordHash: true },
    });
    const accepted = await compare(
      input.password,
      candidate?.passwordHash ?? DUMMY_HASH,
    );
    if (
      !candidate ||
      !accepted ||
      Buffer.byteLength(input.password, 'utf8') > 72
    ) {
      throw new PublicHttpException('Invalid email or password.', 401);
    }
    const { passwordHash, isActive, ...user } = candidate;
    if (!isActive)
      throw new PublicHttpException('Invalid email or password.', 401);
    const { session, record } = await this.prepareSession(user.id);
    // The source row lock orders this insert with account deactivation and session revocation.
    const inserted = await this.prisma.$executeRaw`
      INSERT INTO RefreshToken (id, userId, tokenHash, expiresAt)
      SELECT ${record.id}, id, ${record.tokenHash}, ${record.expiresAt}
      FROM User
      WHERE id = ${user.id}
        AND isActive = TRUE
        AND CAST(passwordHash AS BINARY) = CAST(${passwordHash} AS BINARY)
      FOR SHARE
    `;
    if (inserted !== 1)
      throw new PublicHttpException('Invalid email or password.', 401);
    return { user, ...session };
  }

  private async prepareSession(userId: string) {
    const sessionId = randomUUID();
    const session = await this.issue(userId, sessionId);
    return {
      session,
      record: {
        id: sessionId,
        tokenHash: digest(session.refreshToken),
        expiresAt: session.expiresAt,
      },
    };
  }

  async refresh(token: string | undefined) {
    const claims = await this.verifyRefresh(token);
    if (!claims || !token)
      throw new PublicHttpException('Your session has expired.', 401);
    const now = new Date();
    const user = await this.prisma.user.findFirst({
      where: { id: claims.sub, isActive: true },
      select: SESSION_USER_SELECT,
    });
    if (!user) throw new PublicHttpException('Your session has expired.', 401);
    const replacement = await this.issue(user.id, claims.sid);
    const result = await this.prisma.refreshToken.updateMany({
      where: {
        id: claims.sid,
        userId: user.id,
        tokenHash: digest(token),
        revokedAt: null,
        expiresAt: { gt: now },
        user: { isActive: true },
      },
      data: {
        tokenHash: digest(replacement.refreshToken),
        expiresAt: replacement.expiresAt,
      },
    });
    if (result.count !== 1)
      throw new PublicHttpException('Your session has expired.', 401);
    return { user, ...replacement };
  }

  async logout(token: string | undefined) {
    const claims = await this.verifyRefresh(token);
    if (claims) {
      await this.prisma.refreshToken.updateMany({
        where: { id: claims.sid, userId: claims.sub, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
  }

  private async verifyRefresh(token: string | undefined) {
    if (!token) return undefined;
    try {
      const claims = await this.jwt.verifyAsync<{
        sub?: unknown;
        sid?: unknown;
        typ?: unknown;
      }>(token, {
        secret: this.config.getOrThrow('JWT_REFRESH_SECRET', { infer: true }),
        issuer: ISSUER,
        audience: REFRESH_AUDIENCE,
        algorithms: ['HS256'],
      });
      if (
        claims.typ === 'refresh' &&
        typeof claims.sub === 'string' &&
        typeof claims.sid === 'string'
      ) {
        return { sub: claims.sub, sid: claims.sid };
      }
    } catch {
      return undefined;
    }
  }

  private async issue(userId: string, sessionId: string) {
    const refreshSeconds = durationSeconds(
      this.config.get('JWT_REFRESH_EXPIRES_IN', { infer: true }),
    );
    const expiresAt = new Date(Date.now() + refreshSeconds * 1000);
    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(
        { typ: 'access', sid: sessionId },
        {
          algorithm: 'HS256',
          subject: userId,
          issuer: ISSUER,
          audience: ACCESS_AUDIENCE,
          secret: this.config.getOrThrow('JWT_ACCESS_SECRET', { infer: true }),
          expiresIn: durationSeconds(
            this.config.get('JWT_ACCESS_EXPIRES_IN', { infer: true }),
          ),
        },
      ),
      this.jwt.signAsync(
        { typ: 'refresh', sid: sessionId },
        {
          algorithm: 'HS256',
          subject: userId,
          issuer: ISSUER,
          audience: REFRESH_AUDIENCE,
          jwtid: randomUUID(),
          expiresIn: refreshSeconds,
          secret: this.config.getOrThrow('JWT_REFRESH_SECRET', { infer: true }),
        },
      ),
    ]);
    return { accessToken, refreshToken, expiresAt };
  }
}
