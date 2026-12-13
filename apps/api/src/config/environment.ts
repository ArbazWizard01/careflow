import { z } from 'zod';

function isOrigin(value: string) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && value === url.origin;
  } catch {
    return false;
  }
}

function isTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return /^[A-Za-z]/.test(value);
  } catch {
    return false;
  }
}

export const databaseUrlSchema = z
  .url({ protocol: /^mysql$/ })
  .refine((value) => {
    const url = URL.parse(value);
    return Boolean(url?.hostname && url.username && url.pathname.length > 1);
  });

const environmentSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: databaseUrlSchema,
    FRONTEND_ORIGIN: z
      .string()
      .default('http://localhost:3000')
      .transform((value) => value.split(',').map((origin) => origin.trim()))
      .pipe(z.array(z.string().refine(isOrigin)).min(1)),
    CLINIC_TIMEZONE: z.string().refine(isTimeZone).default('Asia/Kolkata'),
    SWAGGER_ENABLED: z.enum(['true', 'false']).optional(),
    JWT_ACCESS_SECRET: z.union([z.literal(''), z.string().min(32)]).optional(),
    JWT_REFRESH_SECRET: z.union([z.literal(''), z.string().min(32)]).optional(),
    JWT_ACCESS_EXPIRES_IN: z
      .string()
      .regex(/^[1-9]\d*[smhd]$/)
      .default('15m'),
    JWT_REFRESH_EXPIRES_IN: z
      .string()
      .regex(/^[1-9]\d*[smhd]$/)
      .default('7d'),
  })
  .superRefine((value, context) => {
    if (
      value.NODE_ENV === 'production' &&
      (!value.JWT_ACCESS_SECRET || !value.JWT_REFRESH_SECRET)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'],
      });
    }
    if (
      value.JWT_ACCESS_SECRET &&
      value.JWT_ACCESS_SECRET === value.JWT_REFRESH_SECRET
    ) {
      context.addIssue({ code: 'custom', path: ['JWT_REFRESH_SECRET'] });
    }
  });

export type Environment = z.infer<typeof environmentSchema>;

export function validateEnvironment(
  input: Record<string, unknown>,
): Environment {
  const result = environmentSchema.safeParse(input);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join('/'));
    throw new Error(
      `Invalid CareFlow environment (${[...new Set(fields)].join(', ')})`,
    );
  }
  return result.data;
}
