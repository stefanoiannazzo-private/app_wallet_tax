# Immagine della PWA (file statici serviti da nginx). Build dalla radice:
#   docker build -f apps/web/Dockerfile --build-arg VITE_API_URL=https://api.example.it -t wallet-web .
FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/web/package.json apps/web/
COPY packages/tax-engine/package.json packages/tax-engine/
RUN pnpm install --frozen-lockfile --filter @wallet/web...
COPY apps/web apps/web
COPY packages/tax-engine packages/tax-engine
ARG VITE_API_URL
ARG VITE_APP_ENV=production
ENV VITE_API_URL=$VITE_API_URL VITE_APP_ENV=$VITE_APP_ENV
RUN pnpm --filter @wallet/web exec vite build

FROM nginx:1.27-alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
