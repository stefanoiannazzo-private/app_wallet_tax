# Immagine della PWA (file statici serviti da nginx). Build dalla radice:
#   docker build -f apps/web/Dockerfile -t wallet-web .
# VITE_API_URL serve solo se l API sta su un altro dominio (di norma nginx la serve su /api).
FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/web/package.json apps/web/
COPY packages/tax-engine/package.json packages/tax-engine/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter @wallet/web...
COPY apps/web apps/web
COPY packages packages
ARG VITE_API_URL
ARG VITE_APP_ENV=production
ARG VITE_APP_VERSION=dev
ENV VITE_API_URL=$VITE_API_URL VITE_APP_ENV=$VITE_APP_ENV VITE_APP_VERSION=$VITE_APP_VERSION
RUN pnpm --filter @wallet/web exec vite build

FROM nginx:1.27-alpine
# API_UPSTREAM: indirizzo interno dell'API, es. http://api:8080
ENV API_UPSTREAM=http://api:8080 NGINX_ENVSUBST_FILTER=API_UPSTREAM
COPY apps/web/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY apps/web/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
