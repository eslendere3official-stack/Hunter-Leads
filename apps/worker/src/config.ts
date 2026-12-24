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
    // Lighthouse tarda con frecuencia más de 20 segundos por estrategia.
    PAGESPEED_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1_000)
      .max(90_000)
      .default(75_000),
    AUDIT_WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(20).default(3),
    AUDIT_JOB_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(3),
    AUDIT_LEASE_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(30_000)
      .max(900_000)
      .default(120_000),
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
