import type { Usage } from '@hunter-leads/shared';
import { Router } from 'express';
import { env } from '../config/env.js';
import { getWorkspaceContext } from '../middleware/auth-context.js';
import { usedToday } from '../services/integration-quota.js';

export const usageRouter = Router();

usageRouter.get('/', async (_request, response, next) => {
  try {
    const usage: Usage = {
      mode: env.INTEGRATIONS_MODE,
      dailyLimit: env.DAILY_INTEGRATION_LIMIT,
      usedToday: await usedToday(getWorkspaceContext(response).id),
    };
    response.json(usage);
  } catch (error) {
    next(error);
  }
});
