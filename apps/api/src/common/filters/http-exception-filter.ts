import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import type { ApiErrorResponse } from '@careflow/shared';

const PUBLIC_MESSAGES: Partial<Record<number, string>> = {
  [HttpStatus.BAD_REQUEST]: 'Invalid request',
  [HttpStatus.UNAUTHORIZED]: 'Authentication required',
  [HttpStatus.FORBIDDEN]: 'Access denied',
  [HttpStatus.NOT_FOUND]: 'Resource not found',
  [HttpStatus.CONFLICT]: 'Request conflicts with the current state',
  [HttpStatus.TOO_MANY_REQUESTS]: 'Too many requests',
};

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const statusCode =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    if (statusCode >= 500)
      this.logger.error(`Request failed with status ${statusCode}`);

    const payload: ApiErrorResponse = {
      statusCode,
      message:
        PUBLIC_MESSAGES[statusCode] ??
        (statusCode >= 500 ? 'Internal server error' : 'Request failed'),
      timestamp: new Date().toISOString(),
    };
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(statusCode)
      .json(payload);
  }
}
