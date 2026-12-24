# Una sola imagen: la API sirve la web; el worker usa la misma imagen con otro comando.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/database/package.json packages/database/
COPY packages/shared/package.json packages/shared/
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
# El motor de migraciones de Prisma necesita OpenSSL.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production WEB_DIST_DIR=/app/apps/web/dist
COPY --from=build --chown=node:node /app ./
USER node
EXPOSE 4000
CMD ["node", "apps/api/dist/index.js"]
