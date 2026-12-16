import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

function integer(
  value: string | undefined,
  fallback: number,
  min: number,
  max: number,
) {
  const number = value?.trim() ? Number(value) : fallback;
  return Number.isInteger(number) && number >= min && number <= max
    ? number
    : fallback;
}

@Injectable()
export class AssistConfig {
  readonly enabled: boolean;
  readonly primary: { apiKey: string; model: string } | null;
  readonly fallback: { apiKey: string; model: string } | null;
  readonly daily: number;
  readonly global: number;
  readonly rate: number;
  readonly length: number;
  readonly history: number;
  readonly toolCalls: number;
  readonly providerCalls: number;
  readonly providerDaily: number;
  readonly providerGlobal: number;
  readonly output: number;
  readonly timeout: number;
  readonly retries: number;
  readonly actionTtl: number;
  readonly timezone: string;
  readonly emergency: { number: string; region: string } | null;

  constructor(config: ConfigService) {
    const get = (name: string) => config.get<string>(name)?.trim();
    const limit = (name: string, fallback: number, min: number, max: number) =>
      integer(get(name), fallback, min, max);
    function model(key: string | undefined, name: string | undefined) {
      const id = name?.replace(/^models\//, '');
      return key && id && /^gemini-[a-z0-9.-]+$/.test(id)
        ? { apiKey: key, model: id }
        : null;
    }
    this.primary = model(get('GEMINI_API_KEY'), get('GEMINI_MODEL'));
    this.fallback =
      get('AI_FALLBACK_ENABLED') === 'true'
        ? model(
            get('GEMINI_FALLBACK_API_KEY') || get('GEMINI_API_KEY'),
            get('GEMINI_FALLBACK_MODEL'),
          )
        : null;
    this.enabled = get('AI_ENABLED') === 'true' && !!this.primary;
    this.daily = limit('AI_DAILY_MESSAGE_LIMIT', 30, 1, 1000);
    this.global = limit('AI_GLOBAL_DAILY_MESSAGE_LIMIT', 1000, 1, 50_000);
    this.rate = limit('AI_RATE_LIMIT_PER_MINUTE', 5, 1, 60);
    this.length = limit('AI_MAX_MESSAGE_LENGTH', 2000, 1, 4000);
    this.history = limit('AI_MAX_HISTORY_MESSAGES', 12, 0, 24);
    this.toolCalls = limit('AI_MAX_TOOL_CALLS', 5, 1, 10);
    this.providerCalls = limit('AI_MAX_PROVIDER_CALLS', 8, 1, 16);
    this.providerDaily = limit('AI_DAILY_PROVIDER_CALL_LIMIT', 120, 1, 5000);
    this.providerGlobal = limit(
      'AI_GLOBAL_DAILY_PROVIDER_CALL_LIMIT',
      2500,
      1,
      100_000,
    );
    this.output = limit('AI_MAX_OUTPUT_TOKENS', 600, 128, 1200);
    this.timeout = limit('AI_REQUEST_TIMEOUT_MS', 30000, 1000, 60000);
    this.retries = limit('AI_MAX_RETRIES', 1, 0, 2);
    this.actionTtl = limit('AI_ACTION_EXPIRATION_SECONDS', 300, 30, 900);
    this.timezone = get('CLINIC_TIMEZONE') || 'Asia/Kolkata';
    const number = get('AI_EMERGENCY_NUMBER');
    const region = get('AI_EMERGENCY_REGION');
    this.emergency =
      number &&
      region &&
      /^[+\d][\d ()-]{1,20}$/.test(number) &&
      region.length <= 80
        ? { number, region }
        : null;
  }
}
