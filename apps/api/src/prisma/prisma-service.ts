import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { Environment } from '../config/environment';
import { PrismaClient } from '../generated/prisma/client';
import { createMysqlAdapter } from './mysql-adapter';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService<Environment, true>) {
    super({
      adapter: createMysqlAdapter(config.get('DATABASE_URL', { infer: true })),
    });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
