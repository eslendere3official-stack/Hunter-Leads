import { prisma } from '@hunter-leads/database';
import { createAuditRequestSchema } from '@hunter-leads/shared';
import { Router } from 'express';
import { getWorkspaceContext } from '../middleware/auth-context.js';
import { AppError } from '../middleware/error-handler.js';
import { auditWebsite } from '../services/audit-service.js';
import { reserveIntegrationUsage } from '../services/integration-quota.js';

export const auditsRouter = Router();

auditsRouter.post('/', async (request, response, next) => {
  try {
    const input = createAuditRequestSchema.parse(request.body);
    const workspace = getWorkspaceContext(response);

    let auditInput = input;
    if (input.leadId) {
      const lead = await prisma.lead.findUnique({
        where: {
          id_workspaceId: { id: input.leadId, workspaceId: workspace.id },
        },
        select: { website: true },
      });
      if (!lead?.website) {
        throw new AppError(
          'El lead no existe o no tiene un sitio web auditable.',
          404,
          'AUDITABLE_LEAD_NOT_FOUND',
        );
      }
      auditInput = { leadId: input.leadId, website: lead.website };
    }

    await reserveIntegrationUsage(workspace.id, 'website_audit');
    const audit = await auditWebsite(auditInput);
    response.status(201).json(audit);
  } catch (error) {
    next(error);
  }
});
