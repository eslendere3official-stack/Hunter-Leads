import 'dotenv/config';
import { Worker } from 'bullmq';

interface AuditJobData {
  auditId: string;
  website: string;
  workspaceId: string;
  leadId: string;
}

const redisUrl = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379');
const connection = {
  host: redisUrl.hostname,
  port: Number(redisUrl.port || 6379),
  ...(redisUrl.username ? { username: redisUrl.username } : {}),
  ...(redisUrl.password ? { password: redisUrl.password } : {}),
  ...(redisUrl.protocol === 'rediss:' ? { tls: {} } : {}),
};

const auditWorker = new Worker<AuditJobData>(
  'website-audits',
  async (job) => {
    console.info(
      `Procesando auditoría ${job.data.auditId} para ${job.data.website}`,
    );

    return {
      auditId: job.data.auditId,
      acceptedAt: new Date().toISOString(),
      status: 'accepted',
    };
  },
  { connection, concurrency: 3 },
);

auditWorker.on('completed', (job) => {
  console.info(`Auditoría ${job.id ?? 'desconocida'} procesada.`);
});

auditWorker.on('failed', (job, error) => {
  console.error(`Falló la auditoría ${job?.id ?? 'desconocida'}.`, error);
});

async function shutdown(signal: string) {
  console.info(`${signal} recibido. Cerrando el worker…`);
  await auditWorker.close();
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
