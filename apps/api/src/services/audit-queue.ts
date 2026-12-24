import { Queue } from 'bullmq';
import type { AuditJobData } from '@hunter-leads/shared';
import { env } from '../config/env.js';

function createConnection() {
  if (env.REDIS_SOCKET_PATH) {
    return {
      path: env.REDIS_SOCKET_PATH,
      connectTimeout: 5_000,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
    };
  }
  const redisUrl = new URL(env.REDIS_URL);
  return {
    host: redisUrl.hostname,
    port: Number(redisUrl.port || 6379),
    ...(redisUrl.username ? { username: redisUrl.username } : {}),
    ...(redisUrl.password ? { password: redisUrl.password } : {}),
    ...(redisUrl.protocol === 'rediss:' ? { tls: {} } : {}),
    connectTimeout: 5_000,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
  };
}

export const auditQueue = new Queue<AuditJobData>('website-audits', {
  connection: createConnection(),
  defaultJobOptions: {
    attempts: env.AUDIT_JOB_ATTEMPTS,
    backoff: { type: 'exponential', delay: env.AUDIT_JOB_BACKOFF_MS },
    removeOnComplete: { age: 24 * 60 * 60, count: 500 },
    removeOnFail: { age: 7 * 24 * 60 * 60, count: 1_000 },
  },
});

export async function enqueueAudit(data: AuditJobData) {
  const existing = await auditQueue.getJob(data.auditId);
  if (existing) {
    const state = await existing.getState();
    if (state === 'failed' || state === 'completed') {
      await existing.remove();
    } else {
      return existing;
    }
  }
  return auditQueue.add('audit-website', data, { jobId: data.auditId });
}

export async function closeAuditQueue() {
  await auditQueue.close();
}
