import { AuditStatus, prisma } from '@hunter-leads/database';
import { env } from '../config/env.js';
import { enqueueAudit } from './audit-queue.js';

let interval: ReturnType<typeof setInterval> | undefined;
let reconciling = false;

export async function reconcileQueuedAudits() {
  if (reconciling) return;
  reconciling = true;
  try {
    const queued = await prisma.audit.findMany({
      where: {
        OR: [
          { status: AuditStatus.QUEUED },
          {
            status: AuditStatus.RUNNING,
            leaseExpiresAt: { lt: new Date() },
          },
        ],
      },
      select: { id: true, workspaceId: true },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    for (const audit of queued) {
      try {
        await enqueueAudit({
          auditId: audit.id,
          workspaceId: audit.workspaceId,
        });
      } catch (error) {
        console.error(`No se pudo reconciliar la auditoría ${audit.id}.`, error);
      }
    }
  } finally {
    reconciling = false;
  }
}

export function startAuditDispatcher() {
  void reconcileQueuedAudits();
  interval = setInterval(
    () => void reconcileQueuedAudits(),
    env.AUDIT_DISPATCH_INTERVAL_MS,
  );
  interval.unref();
}

export function stopAuditDispatcher() {
  if (interval) clearInterval(interval);
  interval = undefined;
}
