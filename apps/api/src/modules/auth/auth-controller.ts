import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';

import { API_PREFIX, type AuthSession } from '@careflow/shared';
import { AllowedOriginGuard } from '../../common/auth/allowed-origin-guard';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user';
import { CurrentUser } from '../../common/auth/current-user';
import { JwtAuthGuard } from '../../common/auth/jwt-auth-guard';
import type { Environment } from '../../config/environment';
import { PrismaService } from '../../prisma/prisma-service';
import { LoginDto, RegisterDto } from './auth-dto';
import { AuthService, SESSION_USER_SELECT } from './auth-service';

const REFRESH_COOKIE = 'careflow_refresh';

function readRefresh(request: Request) {
  return request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(REFRESH_COOKIE + '='))
    ?.slice(REFRESH_COOKIE.length + 1);
}

@ApiTags('authentication')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService<Environment, true>,
    private readonly prisma: PrismaService,
  ) {}

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.get('NODE_ENV', { infer: true }) === 'production',
      sameSite: 'lax',
      path: '/' + API_PREFIX + '/auth',
    };
  }

  private respond(
    response: Response,
    session: Awaited<ReturnType<AuthService['login']>>,
  ): AuthSession {
    const { refreshToken, expiresAt, user, accessToken } = session;
    response.cookie(REFRESH_COOKIE, refreshToken, {
      ...this.cookieOptions(),
      expires: expiresAt,
    });
    return { user, accessToken };
  }

  @Post('register')
  @UseGuards(AllowedOriginGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Register a patient and set a refresh cookie',
    description:
      'Requires an allowed frontend Origin. Returns a bearer access token and sets a host-only HttpOnly cookie. An existing email returns 409.',
  })
  async register(
    @Body() body: RegisterDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.respond(response, await this.auth.register(body));
  }

  @Post('login')
  @HttpCode(200)
  @UseGuards(AllowedOriginGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Sign in and set a refresh cookie',
    description:
      'Requires an allowed frontend Origin. Invalid credentials or an inactive account return a generic 401.',
  })
  async login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.respond(response, await this.auth.login(body));
  }

  @Post('refresh')
  @HttpCode(200)
  @UseGuards(AllowedOriginGuard, ThrottlerGuard)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary:
      'Rotate the HttpOnly refresh cookie and issue a bearer access token',
    description:
      'Requires the refresh cookie and an allowed frontend Origin. A stale, revoked, or expired token returns 401.',
  })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.respond(
      response,
      await this.auth.refresh(readRefresh(request)),
    );
  }

  @Post('logout')
  @HttpCode(204)
  @UseGuards(AllowedOriginGuard, ThrottlerGuard)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Revoke the refresh session and clear the cookie',
    description:
      'Requires an allowed frontend Origin. Revocation also invalidates existing access tokens from this session.',
  })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.auth.logout(readRefresh(request));
    response.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @Header('Cache-Control', 'no-store')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get the signed-in user and role' })
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: SESSION_USER_SELECT,
    });
  }
}
