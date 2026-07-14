import cors from 'cors';
import express from 'express';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import {
  integrationRateLimit,
  requireLiveIntegrationAccess,
} from './middleware/integration-access.js';
import { auditsRouter } from './routes/audits.js';
import { healthRouter } from './routes/health.js';
import { leadsRouter } from './routes/leads.js';
import { proposalsRouter } from './routes/proposals.js';

export const app = express();

app.disable('x-powered-by');
app.use(pinoHttp());
app.use(
  cors({
    origin: env.APP_ORIGIN,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  }),
);
app.use(express.json({ limit: '1mb' }));

app.use('/api/health', healthRouter);
app.use('/api/v1', integrationRateLimit, requireLiveIntegrationAccess);
app.use('/api/v1/leads', leadsRouter);
app.use('/api/v1/audits', auditsRouter);
app.use('/api/v1/proposals', proposalsRouter);

app.use(notFoundHandler);
app.use(errorHandler);
