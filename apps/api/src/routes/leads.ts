import { Router } from 'express';
import { searchLeadsRequestSchema } from '@hunter-leads/shared';
import { searchLeads } from '../services/lead-service.js';

export const leadsRouter = Router();

leadsRouter.post('/search', async (request, response, next) => {
  try {
    const input = searchLeadsRequestSchema.parse(request.body);
    response.json(await searchLeads(input));
  } catch (error) {
    next(error);
  }
});
