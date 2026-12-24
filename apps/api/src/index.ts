import './load-env.js';
import { app } from './app.js';
import { env } from './config/env.js';
import { closeAuditQueue } from './services/audit-queue.js';
import {
  startAuditDispatcher,
  stopAuditDispatcher,
} from './services/audit-dispatcher.js';
import { warmPlacesIndex } from './services/overture-places.js';
import { prisma } from '@hunter-leads/database';

const server = app.listen(env.PORT, () => {
  startAuditDispatcher();
  // Adelanta la carga del catálogo para que la primera búsqueda no espere.
  if (env.INTEGRATIONS_MODE === 'live') {
    warmPlacesIndex().catch((error: unknown) => console.warn('Overture Maps:', error));
  }
  console.info(`Hunter Leads API disponible en http://localhost:${env.PORT}`);
});

function shutdown(signal: string) {
  console.info(`${signal} recibido. Cerrando la API…`);
  stopAuditDispatcher();
  server.close((error) => {
    void Promise.all([closeAuditQueue(), prisma.$disconnect()]).finally(() => {
      if (error) {
        console.error(error);
        process.exitCode = 1;
      }
    });
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
