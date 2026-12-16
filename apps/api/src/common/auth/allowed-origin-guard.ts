import { PublicHttpException } from '../filters/http-exception-filter';
import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { Environment } from '../../config/environment';

@Injectable()
export class AllowedOriginGuard implements CanActivate {
  constructor(private readonly config: ConfigService<Environment, true>) {}

  canActivate(context: ExecutionContext) {
    const origin = context.switchToHttp().getRequest<Request>().get('Origin');
    if (
      !origin ||
      !this.config.get('FRONTEND_ORIGIN', { infer: true }).includes(origin)
    ) {
      throw new PublicHttpException(
        'This request must come from an allowed CareFlow origin.',
        403,
      );
    }
    return true;
  }
}
