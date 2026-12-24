import { randomUUID } from 'node:crypto';
import {
  AuditSource,
  AuditStatus,
  LeadStatus,
  prisma,
} from '@hunter-leads/database';
import { auditAssumptionsSchema, type AuditJobData } from '@hunter-leads/shared';
import type { Job } from 'bullmq';
import { executeWebsiteAudit } from './audit-engine.js';
import { workerEnv } from './config.js';

function safeError(error: unknown) {
  const message = error instanceof Error ? error.message : 'Error desconocido.';
  return message.replace(/[?&]key=[^&\s]+/gi, '?key=[REDACTED]').slice(0, 1_000);
}

function consumedUnits(source: AuditSource, attempts: number) {
  return source === AuditSource.PAGESPEED ? Math.max(1, attempts) * 2 : 1;
}

async function failExhaustedAudit(
  audit: {
    id: string;
    workspaceId: string;
    usageEventId: string | null;
    source: AuditSource;
    attemptCount: number;
  },
  reason: string,
) {
  const completedAt = new Date();
  await prisma.$transaction(async (transaction) => {
    const failure = await transaction.audit.updateMany({
      where: {
        id: audit.id,
        workspaceId: audit.workspaceId,
        status: { in: [AuditStatus.QUEUED, AuditStatus.RUNNING] },
      },
      data: {
        status: AuditStatus.FAILED,
        error: reason,
        executionToken: null,
        leaseExpiresAt: null,
        completedAt,
      },
    });
    if (failure.count === 0 || !audit.usageEventId) return;
    await transaction.usageEvent.updateMany({
      where: { id: audit.usageEventId, workspaceId: audit.workspaceId },
      data: {
        units: consumedUnits(audit.source, audit.attemptCount),
        metadata: {
          state: 'failed',
          auditId: audit.id,
          attempts: audit.attemptCount,
          failedAt: completedAt.toISOString(),
          reason,
        },
      },
    });
  });
}

export async function processAuditJob(job: Job<AuditJobData>) {
  const audit = await prisma.audit.findUnique({
    where: {
      id_workspaceId: {
        id: job.data.auditId,
        workspaceId: job.data.workspaceId,
      },
    },
  });
  if (!audit) throw new Error('La auditoría encolada ya no existe.');
  if (audit.status === AuditStatus.COMPLETED) {
    return { auditId: audit.id, status: 'already_completed' };
  }
  if (audit.status === AuditStatus.FAILED) {
    return { auditId: audit.id, status: 'already_failed' };
  }
  if (audit.attemptCount >= workerEnv.AUDIT_JOB_ATTEMPTS) {
    await failExhaustedAudit(
      audit,
      'La auditoría agotó el máximo de intentos permitidos.',
    );
    return { auditId: audit.id, status: 'attempts_exhausted' };
  }

  const executionToken = randomUUID();
  const now = new Date();
  const claim = await prisma.audit.updateMany({
    where: {
      id: audit.id,
      workspaceId: audit.workspaceId,
      attemptCount: { lt: workerEnv.AUDIT_JOB_ATTEMPTS },
      OR: [
        { status: AuditStatus.QUEUED },
        {
          status: AuditStatus.RUNNING,
          leaseExpiresAt: { lt: now },
        },
      ],
    },
    data: {
      status: AuditStatus.RUNNING,
      startedAt: audit.startedAt ?? now,
      completedAt: null,
      error: null,
      executionToken,
      leaseExpiresAt: new Date(now.getTime() + workerEnv.AUDIT_LEASE_TIMEOUT_MS),
      attemptCount: { increment: 1 },
    },
  });
  if (claim.count === 0) {
    return { auditId: audit.id, status: 'in_progress_or_superseded' };
  }

  const claimedAudit = await prisma.audit.findFirstOrThrow({
    where: { id: audit.id, workspaceId: audit.workspaceId, executionToken },
  });
  const attemptNumber = claimedAudit.attemptCount;

  try {
    const assumptions = auditAssumptionsSchema.parse(claimedAudit.assumptions);
    const result = await executeWebsiteAudit(claimedAudit.website, assumptions);
    const completedAt = new Date();

    const persisted = await prisma.$transaction(async (transaction) => {
      const completion = await transaction.audit.updateMany({
        where: {
          id: claimedAudit.id,
          workspaceId: claimedAudit.workspaceId,
          status: AuditStatus.RUNNING,
          executionToken,
        },
        data: {
          status: AuditStatus.COMPLETED,
          source:
            result.source === 'pagespeed'
              ? AuditSource.PAGESPEED
              : AuditSource.DEMO,
          performanceScore: result.scores.performance,
          mobileScore: result.scores.mobile,
          seoScore: result.scores.seo,
          conversionScore: result.scores.conversion,
          strategyScores: result.strategies,
          findings: result.findings,
          opportunityEstimate: result.opportunity,
          rawProviderData: result.rawProviderData,
          error: null,
          executionToken: null,
          leaseExpiresAt: null,
          completedAt,
        },
      });
      if (completion.count === 0) return false;

      await transaction.lead.updateMany({
        where: {
          id: claimedAudit.leadId,
          workspaceId: claimedAudit.workspaceId,
          status: { in: [LeadStatus.NEW, LeadStatus.SELECTED] },
        },
        data: { status: LeadStatus.AUDITED },
      });
      if (claimedAudit.usageEventId) {
        await transaction.usageEvent.updateMany({
          where: {
            id: claimedAudit.usageEventId,
            workspaceId: claimedAudit.workspaceId,
          },
          data: {
            units: consumedUnits(claimedAudit.source, attemptNumber),
            metadata: {
              state: 'completed',
              auditId: claimedAudit.id,
              attempts: attemptNumber,
              completedAt: completedAt.toISOString(),
            },
          },
        });
      }
      return true;
    });

    return {
      auditId: claimedAudit.id,
      status: persisted ? 'completed' : 'superseded_attempt',
    };
  } catch (error) {
    const finalAttempt = attemptNumber >= workerEnv.AUDIT_JOB_ATTEMPTS;
    const errorMessage = safeError(error);
    const completedAt = finalAttempt ? new Date() : null;

    await prisma.$transaction(async (transaction) => {
      const failure = await transaction.audit.updateMany({
        where: {
          id: claimedAudit.id,
          workspaceId: claimedAudit.workspaceId,
          status: AuditStatus.RUNNING,
          executionToken,
        },
        data: {
          status: finalAttempt ? AuditStatus.FAILED : AuditStatus.QUEUED,
          error: errorMessage,
          executionToken: null,
          leaseExpiresAt: null,
          completedAt,
        },
      });
      if (
        failure.count === 0 ||
        !finalAttempt ||
        !claimedAudit.usageEventId
      ) {
        return;
      }
      await transaction.usageEvent.updateMany({
        where: {
          id: claimedAudit.usageEventId,
          workspaceId: claimedAudit.workspaceId,
        },
        data: {
          units: consumedUnits(claimedAudit.source, attemptNumber),
          metadata: {
            state: 'failed',
            auditId: claimedAudit.id,
            attempts: attemptNumber,
            failedAt: completedAt!.toISOString(),
            reason: errorMessage,
          },
        },
      });
    });
    throw error;
  }
}

export async function finalizeFailedAuditJob(
  job: Job<AuditJobData>,
  error: unknown,
) {
  if ((await job.getState()) !== 'failed') return;
  const audit = await prisma.audit.findUnique({
    where: {
      id_workspaceId: {
        id: job.data.auditId,
        workspaceId: job.data.workspaceId,
      },
    },
  });
  if (
    !audit ||
    audit.status === AuditStatus.COMPLETED ||
    audit.status === AuditStatus.FAILED
  ) {
    return;
  }
  await failExhaustedAudit(audit, safeError(error));
}
