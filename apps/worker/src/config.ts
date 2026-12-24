import { z } from 'zod';

const optionalSecret = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().min(1).optional(),
);

const workerEnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    DATABASE_URL: z.string().min(1),
    REDIS_URL: z.url().default('redis://localhost:6379'),
    REDIS_SOCKET_PATH: optionalSecret,
    INTEGRATIONS_MODE: z.enum(['demo', 'live']).default('demo'),
    PAGESPEED_API_KEY: optionalSecret,
    EXTERNAL_REQUEST_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1_000)
      .max(60_000)
      .default(10_000),
    AUDIT_WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(20).default(3),
    AUDIT_JOB_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(3),
    AUDIT_LEASE_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(30_000)
      .max(900_000)
      .default(120_000),
  })
  .superRefine((value, context) => {
    if (value.INTEGRATIONS_MODE === 'live' && !value.PAGESPEED_API_KEY) {
      context.addIssue({
        code: 'custom',
        message: 'PAGESPEED_API_KEY es obligatoria en modo live.',
        path: ['PAGESPEED_API_KEY'],
      });
    }
  });

export const workerEnv = workerEnvSchema.parse(process.env);

export function redisConnection() {
  if (workerEnv.REDIS_SOCKET_PATH) {
    return { path: workerEnv.REDIS_SOCKET_PATH, maxRetriesPerRequest: null };
  }
  const redisUrl = new URL(workerEnv.REDIS_URL);
  return {
    host: redisUrl.hostname,
    port: Number(redisUrl.port || 6379),
    ...(redisUrl.username ? { username: redisUrl.username } : {}),
    ...(redisUrl.password ? { password: redisUrl.password } : {}),
    ...(redisUrl.protocol === 'rediss:' ? { tls: {} } : {}),
    maxRetriesPerRequest: null,
  };
}
