import { randomUUID } from 'node:crypto';
import { AuditSource, AuditStatus, prisma } from '@hunter-leads/database';
import {
  auditAssumptionsSchema,
  calculateOpportunity,
  createAuditRequestSchema,
  defaultAuditAssumptions,
  listAuditsQuerySchema,
  updateOpportunityRequestSchema,
} from '@hunter-leads/shared';
import { Router } from 'express';
import { env } from '../config/env.js';
import { getWorkspaceContext } from '../middleware/auth-context.js';
import { AppError } from '../middleware/error-handler.js';
import { enqueueAudit } from '../services/audit-queue.js';
import { serializeAudit } from '../services/audit-records.js';
import {
  markIntegrationUsage,
  reserveIntegrationUsage,
} from '../services/integration-quota.js';

export const auditsRouter = Router();

const activeStatuses = [AuditStatus.QUEUED, AuditStatus.RUNNING];

function auditSource() {
  if (env.INTEGRATIONS_MODE !== 'live') return AuditSource.DEMO;
  if (!env.PAGESPEED_API_KEY) {
    throw new AppError(
      'Falta configurar PAGESPEED_API_KEY para auditar sitios web.',
      503,
      'PAGESPEED_NOT_CONFIGURED',
    );
  }
  return AuditSource.PAGESPEED;
}

auditsRouter.get('/', async (request, response, next) => {
  try {
    const query = listAuditsQuerySchema.parse(request.query);
    const workspace = getWorkspaceContext(response);
    const audits = await prisma.audit.findMany({
      where: {
        workspaceId: workspace.id,
        ...(query.leadId ? { leadId: query.leadId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    response.json({ audits: audits.map(serializeAudit) });
  } catch (error) {
    next(error);
  }
});

auditsRouter.get('/:auditId', async (request, response, next) => {
  try {
    const workspace = getWorkspaceContext(response);
    const audit = await prisma.audit.findUnique({
      where: {
        id_workspaceId: {
          id: request.params.auditId,
          workspaceId: workspace.id,
        },
      },
    });
    if (!audit) {
      throw new AppError('La auditoría no existe.', 404, 'AUDIT_NOT_FOUND');
    }
    response.json(serializeAudit(audit));
  } catch (error) {
    next(error);
  }
});

auditsRouter.post('/', async (request, response, next) => {
  try {
    const input = createAuditRequestSchema.parse(request.body);
    const workspace = getWorkspaceContext(response);
    const assumptions = auditAssumptionsSchema.parse(
      input.assumptions ?? defaultAuditAssumptions,
    );
    const auditId = randomUUID();
    const source = auditSource();

    const result = await prisma.$transaction(async (transaction) => {
      await transaction.$executeRaw`
        SELECT pg_advisory_xact_lock(
          hashtextextended(${'hunter-leads:audit:' + workspace.id + ':' + input.leadId}, 0)
        )
      `;

      const lead = await transaction.lead.findUnique({
        where: {
          id_workspaceId: { id: input.leadId, workspaceId: workspace.id },
        },
        select: { id: true, website: true },
      });
      if (!lead?.website) {
        throw new AppError(
          'El lead no existe o no tiene un sitio web auditable.',
          404,
          'AUDITABLE_LEAD_NOT_FOUND',
        );
      }

      const activeAudit = await transaction.audit.findFirst({
        where: {
          workspaceId: workspace.id,
          leadId: lead.id,
          status: { in: activeStatuses },
        },
        orderBy: { createdAt: 'desc' },
      });
      if (activeAudit) return { audit: activeAudit, created: false };

      const usage = await reserveIntegrationUsage(
        workspace.id,
        'website_audit',
        {
          transaction,
          metadata: { auditId, leadId: lead.id },
          units:
            source === AuditSource.PAGESPEED
              ? env.AUDIT_JOB_ATTEMPTS * 2
              : 1,
        },
      );
      const audit = await transaction.audit.create({
        data: {
          id: auditId,
          workspaceId: workspace.id,
          leadId: lead.id,
          website: lead.website,
          source,
          status: AuditStatus.QUEUED,
          usageEventId: usage?.id,
          assumptions,
        },
      });
      return { audit, created: true };
    });

    if (result.audit.status === AuditStatus.QUEUED) {
      try {
        await enqueueAudit({
          auditId: result.audit.id,
          workspaceId: workspace.id,
        });
      } catch {
        if (result.created) {
          await prisma.$transaction(async (transaction) => {
            await transaction.audit.updateMany({
              where: {
                id: result.audit.id,
                workspaceId: workspace.id,
                status: AuditStatus.QUEUED,
              },
              data: {
                status: AuditStatus.FAILED,
                error: 'La cola de auditorías no está disponible.',
                completedAt: new Date(),
              },
            });
            await markIntegrationUsage(
              workspace.id,
              result.audit.usageEventId,
              'failed',
              { reason: 'queue_unavailable', auditId: result.audit.id },
              transaction,
              0,
            );
          });
        }
        throw new AppError(
          'No pudimos programar la auditoría. Inténtalo de nuevo.',
          503,
          'AUDIT_QUEUE_UNAVAILABLE',
        );
      }
    }

    response
      .status(result.created ? 202 : 200)
      .json(serializeAudit(result.audit));
  } catch (error) {
    next(error);
  }
});

auditsRouter.patch('/:auditId/opportunity', async (request, response, next) => {
  try {
    const input = updateOpportunityRequestSchema.parse(request.body);
    const workspace = getWorkspaceContext(response);
    const current = await prisma.audit.findUnique({
      where: {
        id_workspaceId: {
          id: request.params.auditId,
          workspaceId: workspace.id,
        },
      },
    });
    if (
      !current ||
      current.status !== AuditStatus.COMPLETED ||
      current.performanceScore === null ||
      current.mobileScore === null ||
      current.seoScore === null ||
      current.conversionScore === null
    ) {
      throw new AppError(
        'La auditoría no existe o todavía no está completa.',
        409,
        'COMPLETED_AUDIT_REQUIRED',
      );
    }

    const opportunity = calculateOpportunity(
      {
        performance: current.performanceScore,
        mobile: current.mobileScore,
        seo: current.seoScore,
        conversion: current.conversionScore,
      },
      input.assumptions,
    );
    const updated = await prisma.audit.update({
      where: {
        id_workspaceId: {
          id: current.id,
          workspaceId: workspace.id,
        },
      },
      data: {
        assumptions: input.assumptions,
        opportunityEstimate: opportunity,
      },
    });
    response.json(serializeAudit(updated));
  } catch (error) {
    next(error);
  }
});
