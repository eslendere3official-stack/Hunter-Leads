import { z } from 'zod';

const optionalSecret = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().min(1).optional(),
);

const booleanFromEnv = z.preprocess(
  (value) => {
    if (value === 'true') return true;
    if (value === 'false' || value === '' || value === undefined) return false;
    return value;
  },
  z.boolean(),
);

const urlWithDefault = (fallback: string) =>
  z.preprocess(
    (value) => value || process.env.RENDER_EXTERNAL_URL || fallback,
    z.url(),
  );

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    // Render publica RENDER_EXTERNAL_URL; sirve de valor por defecto en producción.
    APP_ORIGIN: urlWithDefault('http://localhost:5173'),
    AUTH_BASE_URL: urlWithDefault('http://localhost:4000'),
    // Carpeta con la web compilada. Si se define, la API también sirve la web.
    WEB_DIST_DIR: optionalSecret,
    DATABASE_URL: z.string().min(1),
    BETTER_AUTH_SECRET: z.string().min(32),
    AUTH_ALLOW_PUBLIC_REGISTRATION: booleanFromEnv,
    AUTH_ALLOW_PASSWORD_SIGNUP: booleanFromEnv,
    AUTH_ALLOWED_EMAILS: z.string().default(''),
    GOOGLE_CLIENT_ID: optionalSecret,
    GOOGLE_CLIENT_SECRET: optionalSecret,
    INTEGRATIONS_MODE: z.enum(['demo', 'live']).default('demo'),
    EXTERNAL_REQUEST_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1_000)
      .max(60_000)
      .default(10_000),
    RATE_LIMIT_MAX_REQUESTS: z.coerce
      .number()
      .int()
      .min(10)
      .max(1_000)
      .default(60),
    DAILY_INTEGRATION_LIMIT: z.coerce
      .number()
      .int()
      .min(1)
      .max(100_000)
      .default(100),
    GLOBAL_DAILY_INTEGRATION_LIMIT: z.coerce
      .number()
      .int()
      .min(1)
      .max(1_000_000)
      .default(1_000),
    GOOGLE_MAPS_API_KEY: optionalSecret,
    PAGESPEED_API_KEY: optionalSecret,
    GEMINI_API_KEY: optionalSecret,
    GEMINI_MODEL: z.string().min(1).default('gemini-3.8-flash'),
    GEMINI_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1_000)
      .max(120_000)
      .default(45_000),
    REDIS_URL: z.url().default('redis://localhost:6379'),
    REDIS_SOCKET_PATH: optionalSecret,
    AUDIT_JOB_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(3),
    AUDIT_JOB_BACKOFF_MS: z.coerce
      .number()
      .int()
      .min(100)
      .max(300_000)
      .default(5_000),
    AUDIT_DISPATCH_INTERVAL_MS: z.coerce
      .number()
      .int()
      .min(1_000)
      .max(300_000)
      .default(15_000),
  })
  .superRefine((value, context) => {
    if (
      Boolean(value.GOOGLE_CLIENT_ID) !== Boolean(value.GOOGLE_CLIENT_SECRET)
    ) {
      context.addIssue({
        code: 'custom',
        message: 'GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET deben configurarse juntos.',
        path: ['GOOGLE_CLIENT_ID'],
      });
    }
  });

export const env = envSchema.parse(process.env);
