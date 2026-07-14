import {
  searchLeadsRequestSchema,
  updateLeadRequestSchema,
} from '@hunter-leads/shared';
import { Router } from 'express';
import { getWorkspaceContext } from '../middleware/auth-context.js';
import {
  listLeadInteractions,
  listLeads,
  searchAndPersistLeads,
  updateLead,
} from '../services/lead-service.js';

export const leadsRouter = Router();

leadsRouter.get('/', async (_request, response, next) => {
  try {
    const workspace = getWorkspaceContext(response);
    response.json({ leads: await listLeads(workspace.id) });
  } catch (error) {
    next(error);
  }
});

leadsRouter.post('/search', async (request, response, next) => {
  try {
    const input = searchLeadsRequestSchema.parse(request.body);
    const workspace = getWorkspaceContext(response);
    response.json(await searchAndPersistLeads(input, workspace.id));
  } catch (error) {
    next(error);
  }
});

leadsRouter.patch('/:leadId', async (request, response, next) => {
  try {
    const input = updateLeadRequestSchema.parse(request.body);
    const workspace = getWorkspaceContext(response);
    response.json(
      await updateLead(
        workspace.id,
        workspace.membershipId,
        request.params.leadId,
        input,
      ),
    );
  } catch (error) {
    next(error);
  }
});

leadsRouter.get('/:leadId/interactions', async (request, response, next) => {
  try {
    const workspace = getWorkspaceContext(response);
    response.json({
      interactions: await listLeadInteractions(
        workspace.id,
        request.params.leadId,
      ),
    });
  } catch (error) {
    next(error);
  }
});
