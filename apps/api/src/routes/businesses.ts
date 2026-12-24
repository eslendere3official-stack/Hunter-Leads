import {
  businessContactRequestSchema,
  listCitiesQuerySchema,
  searchBusinessesRequestSchema,
} from '@hunter-leads/shared';
import { Router } from 'express';
import { getWorkspaceContext } from '../middleware/auth-context.js';
import { saveBusinessContact, searchBusinesses } from '../services/business-service.js';
import { findCities } from '../services/city-service.js';

export const citiesRouter = Router();

citiesRouter.get('/', async (request, response, next) => {
  try {
    const { q } = listCitiesQuerySchema.parse(request.query);
    response.json({ cities: await findCities(q) });
  } catch (error) {
    next(error);
  }
});

export const businessesRouter = Router();

businessesRouter.post('/search', async (request, response, next) => {
  try {
    const input = searchBusinessesRequestSchema.parse(request.body);
    response.json(await searchBusinesses(input, getWorkspaceContext(response).id));
  } catch (error) {
    next(error);
  }
});

businessesRouter.post('/contact', async (request, response, next) => {
  try {
    const input = businessContactRequestSchema.parse(request.body);
    response
      .status(201)
      .json(await saveBusinessContact(input, getWorkspaceContext(response).id));
  } catch (error) {
    next(error);
  }
});
