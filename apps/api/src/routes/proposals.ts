import { Router } from 'express';
import { createProposalRequestSchema } from '@hunter-leads/shared';
import { generateProposal } from '../services/proposal-service.js';

export const proposalsRouter = Router();

proposalsRouter.post('/', async (request, response, next) => {
  try {
    const input = createProposalRequestSchema.parse(request.body);
    response.status(201).json(await generateProposal(input));
  } catch (error) {
    next(error);
  }
});
