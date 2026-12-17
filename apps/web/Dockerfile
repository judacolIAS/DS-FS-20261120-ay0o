# syntax=docker/dockerfile:1
# Build context: repository root.  docker build -f apps/web/Dockerfile .

ARG NODE_VERSION=26
ARG PNPM_VERSION=12.29.0

FROM node:${NODE_VERSION}-alpine AS base
ARG PNPM_VERSION
RUN npm install --global --no-fund --no-audit pnpm@${PNPM_VERSION}
ENV npm_config_store_dir=/pnpm/store
WORKDIR /repo

# ---- build: typecheck + static Vite bundle ------------------------------------
FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN --mount=type=cache,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter web...
COPY apps/web apps/web
# VITE_API_URL is intentionally unset: the bundle calls the relative /api, proxied by Nginx.
RUN pnpm --filter web build

# ---- runtime: Nginx (non-root, port 8080) serving static files ----------------
FROM nginxinc/nginx-unprivileged:stable-alpine AS runtime
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:8080/healthz || exit 1
