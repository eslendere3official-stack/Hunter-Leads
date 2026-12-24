import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

config({ path: ['.env', '../../.env'], quiet: true });

export default defineConfig({
  schema: 'schema.prisma',
  migrations: {
    path: 'migrations',
  },
  datasource: {
    // `prisma generate` no necesita una base de datos real (p. ej. al construir la imagen).
    url: process.env.DATABASE_URL ?? '',
  },
});
