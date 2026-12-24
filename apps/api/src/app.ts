import path from 'node:path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { toNodeHandler } from 'better-auth/node';
import { pinoHttp } from 'pino-http';
import { auth, googleAuthEnabled } from './auth.js';
import { env } from './config/env.js';
import {
  requireSession,
  requireWorkspace,
} from './middleware/auth-context.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { integrationRateLimit } from './middleware/integration-access.js';
import { accountRouter } from './routes/account.js';
import { activityRouter } from './routes/activity.js';
import { auditsRouter } from './routes/audits.js';
import { healthRouter } from './routes/health.js';
import { leadsRouter } from './routes/leads.js';
import { proposalsRouter } from './routes/proposals.js';
import { usageRouter } from './routes/usage.js';

export const app = express();

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'https:'],
        // En local la web compilada se sirve por HTTP.
        ...(env.APP_ORIGIN.startsWith('https:')
          ? {}
          : { upgradeInsecureRequests: null }),
      },
    },
  }),
);
app.use(
  pinoHttp({
    redact: {
      paths: [
        'req.headers.cookie',
        'req.headers.authorization',
        'res.headers["set-cookie"]',
      ],
      censor: '[REDACTED]',
    },
  }),
);
app.use(
  cors({
    origin: env.APP_ORIGIN,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    credentials: true,
  }),
);

app.get('/api/auth-config', (_request, response) => {
  response.json({
    googleAuthEnabled,
    passwordSignupEnabled: env.AUTH_ALLOW_PASSWORD_SIGNUP,
  });
});
app.all('/api/auth/*splat', toNodeHandler(auth));

app.use(express.json({ limit: '1mb' }));
app.use('/api/health', healthRouter);
app.use('/api/v1', requireSession);
app.use('/api/v1/account', accountRouter);
app.use('/api/v1', requireWorkspace, integrationRateLimit);
app.use('/api/v1/leads', leadsRouter);
app.use('/api/v1/audits', auditsRouter);
app.use('/api/v1/proposals', proposalsRouter);
app.use('/api/v1/activity', activityRouter);
app.use('/api/v1/usage', usageRouter);

if (env.WEB_DIST_DIR) {
  const webDirectory = path.resolve(env.WEB_DIST_DIR);
  app.use(express.static(webDirectory));
  app.get(/^\/(?!api(?:\/|$))/, (_request, response) => {
    response.sendFile(path.join(webDirectory, 'index.html'));
  });
}

app.use(notFoundHandler);
app.use(errorHandler);
