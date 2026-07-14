import { Router } from 'express';
import { createAuditRequestSchema } from '@hunter-leads/shared';
import { auditWebsite } from '../services/audit-service.js';

export const auditsRouter = Router();

auditsRouter.post('/', async (request, response, next) => {
  try {
    const input = createAuditRequestSchema.parse(request.body);
    response.status(201).json(await auditWebsite(input));
  } catch (error) {
    next(error);
  }
});
