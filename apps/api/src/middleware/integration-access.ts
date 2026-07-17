import type { RequestHandler } from 'express';
import { env } from '../config/env.js';

interface RateBucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateBucket>();
const WINDOW_MS = 60_000;

export const integrationRateLimit: RequestHandler = (request, response, next) => {
  const now = Date.now();
  const workspaceId = (response.locals as { workspaceContext?: { id: string } })
    .workspaceContext?.id;
  const key = workspaceId ?? request.ip ?? 'unknown';
  const current = buckets.get(key);
  const bucket =
    !current || current.resetAt <= now
      ? { count: 0, resetAt: now + WINDOW_MS }
      : current;

  bucket.count += 1;
  buckets.set(key, bucket);

  response.setHeader('RateLimit-Limit', env.RATE_LIMIT_MAX_REQUESTS);
  response.setHeader(
    'RateLimit-Remaining',
    Math.max(0, env.RATE_LIMIT_MAX_REQUESTS - bucket.count),
  );
  response.setHeader('RateLimit-Reset', Math.ceil(bucket.resetAt / 1_000));

  if (bucket.count > env.RATE_LIMIT_MAX_REQUESTS) {
    response.status(429).json({
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Se alcanzó el límite temporal de solicitudes.',
      },
    });
    return;
  }

  next();
};
