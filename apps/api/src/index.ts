import 'dotenv/config';
import { app } from './app.js';
import { env } from './config/env.js';

const server = app.listen(env.PORT, () => {
  console.info(`Hunter Leads API disponible en http://localhost:${env.PORT}`);
});

function shutdown(signal: string) {
  console.info(`${signal} recibido. Cerrando la API…`);
  server.close((error) => {
    if (error) {
      console.error(error);
      process.exitCode = 1;
    }
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
