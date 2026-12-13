import { Controller, Get, Header } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { APP_NAME, type HealthResponse } from '@careflow/shared';

@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({
    schema: {
      type: 'object',
      required: ['name', 'status', 'timestamp'],
      properties: {
        name: { type: 'string', example: APP_NAME },
        status: { type: 'string', enum: ['ok'] },
        timestamp: { type: 'string', format: 'date-time' },
      },
    },
  })
  getHealth(): HealthResponse {
    return {
      name: APP_NAME,
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }
}
