import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ApiErrorResponse } from '@careflow/shared';

const PUBLIC_MESSAGES: Partial<Record<number, string>> = {
  400: 'Invalid request',
  401: 'Authentication required',
  403: 'Access denied',
  404: 'Resource not found',
  409: 'Request conflicts with the current state',
  429: 'Too many attempts. Wait a minute and try again.',
  503: 'CareFlow is temporarily unavailable. Please try again.',
};

const PRISMA_STATUS: Record<string, number> = {
  P1001: 503,
  P1002: 503,
  P1008: 503,
  P1017: 503,
  P2024: 503,
  P2037: 503,
  P2028: 503,
  P2002: 409,
  P2003: 409,
  P2014: 409,
  P2034: 409,
  P2000: 400,
  P2004: 400,
  P2006: 400,
  P2007: 400,
  P2011: 400,
  P2018: 404,
  P2025: 404,
};

const DB_TRANSPORT_CODES = new Set([
  'ECONNREFUSED',
  'ETIMEDOUT',
  'ENETUNREACH',
  'ECONNRESET',
  'EAI_AGAIN',
  'ER_GET_CONNECTION_TIMEOUT',
  'ER_CONNECTION_TIMEOUT',
  'ER_SOCKET_UNEXPECTED_CLOSE',
  'ER_CON_COUNT_ERROR',
]);

// Prisma wraps unmapped MariaDB client errors under P2039 (P2010 for raw queries).
const MYSQL_UNAVAILABLE_CODES = new Set([
  '1040',
  '1053',
  '1203',
  '45009',
  '45013',
  '45028',
]);

function mysqlStatus(input: unknown) {
  if (!input || typeof input !== 'object') return undefined;
  const { kind, originalCode, state } = input as Record<string, unknown>;
  if (kind !== 'mysql') return undefined;
  if (
    (typeof originalCode === 'string' &&
      MYSQL_UNAVAILABLE_CODES.has(originalCode)) ||
    (typeof state === 'string' && state.startsWith('08'))
  )
    return 503;
  if (originalCode === '3819' || originalCode === '4025') return 400;
  if (originalCode === '1213' || originalCode === '1205') return 409;
}

export class PublicHttpException extends HttpException {}

export class RetryAfterException extends PublicHttpException {
  constructor(
    message: string,
    readonly retryAt: Date,
  ) {
    super(message, 429);
  }
}

function databaseFailure(
  error: unknown,
): { status: number; code?: string } | undefined {
  const seen = new Set<object>();
  let current = error;
  while (current && typeof current === 'object' && !seen.has(current)) {
    seen.add(current);
    const record = current as Record<string, unknown>;
    const ctor = current.constructor?.name;
    const isDatabaseError =
      typeof ctor === 'string' &&
      /PrismaClient|SqlError|DriverAdapterError/.test(ctor);
    const code = record.code ?? record.errorCode;
    if (typeof code === 'string') {
      if (
        DB_TRANSPORT_CODES.has(code) ||
        (isDatabaseError && /^P\d{4}$/.test(code) && PRISMA_STATUS[code])
      ) {
        return { status: PRISMA_STATUS[code] ?? 503, code };
      }
    }
    if (isDatabaseError && (code === 'P2039' || code === 'P2010')) {
      const meta = record.meta as
        { driverAdapterError?: { cause?: unknown } } | undefined;
      const status = mysqlStatus(meta?.driverAdapterError?.cause);
      if (status) return { status, code };
    }
    const cause = record.cause;
    if (isDatabaseError) {
      const status = mysqlStatus(cause);
      if (status) return { status };
    }
    if (cause && typeof cause === 'object' && 'kind' in cause) {
      if (
        [
          'DatabaseNotReachable',
          'ConnectionClosed',
          'SocketTimeout',
          'PoolTimeout',
          'TooManyConnections',
        ].includes(String(cause.kind))
      ) {
        return { status: 503 };
      }
    }
    current = cause;
  }
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const failure = databaseFailure(exception);
    const statusCode =
      exception instanceof HttpException
        ? exception.getStatus()
        : (failure?.status ?? HttpStatus.INTERNAL_SERVER_ERROR);
    const http = host.switchToHttp();
    if (statusCode >= 500) {
      const method = http.getRequest<Request>().method;
      this.logger.error(
        `${method} request failed with status ${statusCode}${failure?.code ? ` (${failure.code})` : ''}`,
      );
    }

    const payload: ApiErrorResponse = {
      statusCode,
      message:
        exception instanceof PublicHttpException
          ? exception.message
          : failure?.code === 'P2002'
            ? 'A record with these details already exists.'
            : failure?.code === 'P2003'
              ? 'This record is still used by another record.'
              : (PUBLIC_MESSAGES[statusCode] ??
                (statusCode >= 500
                  ? 'Internal server error'
                  : 'Request failed')),
      timestamp: new Date().toISOString(),
    };
    const response = http.getResponse<Response>();
    if (exception instanceof RetryAfterException) {
      response.set(
        'Retry-After',
        String(
          Math.max(1, Math.ceil((+exception.retryAt - Date.now()) / 1000)),
        ),
      );
    }
    response.status(statusCode).set('Cache-Control', 'no-store').json(payload);
  }
}
