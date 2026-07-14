import { z } from 'zod';

const optionalSecret = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().min(1).optional(),
);

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    APP_ORIGIN: z.url().default('http://localhost:5173'),
    INTEGRATIONS_MODE: z.enum(['demo', 'live']).default('demo'),
    API_ACCESS_TOKEN: optionalSecret,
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
    GOOGLE_MAPS_API_KEY: optionalSecret,
    PAGESPEED_API_KEY: optionalSecret,
    GEMINI_API_KEY: optionalSecret,
    GEMINI_MODEL: z.string().min(1).default('gemini-3.5-flash'),
  })
  .superRefine((value, context) => {
    if (value.INTEGRATIONS_MODE === 'live' && !value.API_ACCESS_TOKEN) {
      context.addIssue({
        code: 'custom',
        message: 'API_ACCESS_TOKEN es obligatorio en modo live.',
        path: ['API_ACCESS_TOKEN'],
      });
    }
  });

export const env = envSchema.parse(process.env);
