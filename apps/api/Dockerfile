# Immagine dell'API. Build dalla radice del repository:
#   docker build -f apps/api/Dockerfile -t wallet-api .
FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY packages/tax-engine/package.json packages/tax-engine/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter @wallet/api...
COPY apps/api apps/api
COPY packages packages
RUN pnpm --filter @wallet/api build \
 && pnpm --filter @wallet/api deploy --prod --legacy /out \
 && cp -r apps/api/dist apps/api/drizzle /out/

FROM node:22-alpine
ENV NODE_ENV=production PORT=8080
WORKDIR /app
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/health || exit 1
CMD ["node", "dist/server.js"]
