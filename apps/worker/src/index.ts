import 'dotenv/config';
import { Worker } from 'bullmq';
import type { AuditJobData } from '@hunter-leads/shared';
import { prisma } from '@hunter-leads/database';
import { redisConnection, workerEnv } from './config.js';
import {
  finalizeFailedAuditJob,
  processAuditJob,
} from './process-audit.js';

const auditWorker = new Worker<AuditJobData>(
  'website-audits',
  processAuditJob,
  {
    connection: redisConnection(),
    concurrency: workerEnv.AUDIT_WORKER_CONCURRENCY,
  },
);

auditWorker.on('completed', (job) => {
  console.info(`Auditoría ${job.id ?? 'desconocida'} completada.`);
});

auditWorker.on('failed', (job, error) => {
  console.error(
    `Falló el intento de auditoría ${job?.id ?? 'desconocida'}: ${error.message}`,
  );
  if (job) {
    void finalizeFailedAuditJob(job, error).catch((reconciliationError) => {
      console.error(
        `No se pudo reconciliar el fallo de ${job.id ?? 'desconocida'}.`,
        reconciliationError,
      );
    });
  }
});

async function shutdown(signal: string) {
  console.info(`${signal} recibido. Cerrando el worker…`);
  await auditWorker.close();
  await prisma.$disconnect();
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
