import { AuditStatus, prisma } from '@hunter-leads/database';
import { listActivityQuerySchema } from '@hunter-leads/shared';
import type { Activity } from '@hunter-leads/shared';
import { Router } from 'express';
import { getWorkspaceContext } from '../middleware/auth-context.js';

export const activityRouter = Router();

const MAX_ITEMS = 100;

activityRouter.get('/', async (request, response, next) => {
  try {
    const { days } = listActivityQuerySchema.parse(request.query);
    const { id: workspaceId } = getWorkspaceContext(response);
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1_000);
    const lead = { select: { name: true } };

    const [searches, audits, proposals, interactions] = await Promise.all([
      prisma.searchRun.findMany({
        where: { workspaceId, createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
        take: MAX_ITEMS,
      }),
      prisma.audit.findMany({
        where: {
          workspaceId,
          status: { in: [AuditStatus.COMPLETED, AuditStatus.FAILED] },
          completedAt: { gte: since },
        },
        select: { id: true, leadId: true, status: true, completedAt: true, lead },
        orderBy: { completedAt: 'desc' },
        take: MAX_ITEMS,
      }),
      prisma.proposal.findMany({
        where: { workspaceId, createdAt: { gte: since } },
        select: { id: true, leadId: true, subject: true, createdAt: true, lead },
        orderBy: { createdAt: 'desc' },
        take: MAX_ITEMS,
      }),
      prisma.interaction.findMany({
        where: { workspaceId, createdAt: { gte: since } },
        include: { lead },
        orderBy: { createdAt: 'desc' },
        take: MAX_ITEMS,
      }),
    ]);

    const activity: Activity[] = [
      ...searches.map((search) => ({
        id: `search-${search.id}`,
        type: 'search' as const,
        leadId: null,
        subject: `${search.query} en ${search.location}`,
        detail: `${search.resultCount} resultados`,
        createdAt: search.createdAt.toISOString(),
      })),
      ...audits.map((audit) => ({
        id: `audit-${audit.id}`,
        type:
          audit.status === AuditStatus.COMPLETED
            ? ('audit_completed' as const)
            : ('audit_failed' as const),
        leadId: audit.leadId,
        subject: audit.lead.name,
        detail: null,
        createdAt: audit.completedAt!.toISOString(),
      })),
      ...proposals.map((proposal) => ({
        id: `proposal-${proposal.id}`,
        type: 'proposal_created' as const,
        leadId: proposal.leadId,
        subject: proposal.lead.name,
        detail: proposal.subject,
        createdAt: proposal.createdAt.toISOString(),
      })),
      ...interactions.map((interaction) => ({
        id: `interaction-${interaction.id}`,
        type: interaction.type.toLowerCase() as Activity['type'],
        leadId: interaction.leadId,
        subject: interaction.lead.name,
        // En los cambios de estado, el detalle es el nuevo estado.
        detail:
          interaction.body ??
          (interaction.metadata as { to?: string } | null)?.to ??
          null,
        createdAt: interaction.createdAt.toISOString(),
      })),
    ]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, MAX_ITEMS);

    response.json({ activity });
  } catch (error) {
    next(error);
  }
});
