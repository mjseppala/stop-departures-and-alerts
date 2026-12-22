# syntax=docker/dockerfile:1
# The app image and its helpers. Stages: deps -> dev (checks, function bundle) -> builder -> runner (what runs),
# plus e2e (Playwright against a running runner). Build context: the repository root.

# node:24.24.0-slim, digest resolved on 2026-12-15.
ARG NODE_IMAGE=node:24.24.0-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN --mount=type=cache,target=/root/.npm npm ci --ignore-scripts --no-audit --no-fund

# Everything `npm run verify` and `npm run functions:build` need (demo.sh step 1 and 2).
FROM deps AS dev
ENV NEXT_TELEMETRY_DISABLED=1
COPY . .

# `next build` type-checks; prerendering reads the timetable in process from fixture/ (no network).
FROM dev AS builder
RUN npm run build

# Runner shaped after the official example: vercel/next.js, examples/with-docker/Dockerfile (canary branch).
FROM ${NODE_IMAGE} AS runner
WORKDIR /app
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    KEEP_ALIVE_TIMEOUT=65000 \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
# Writable caches; under read_only: true each is a tmpfs mount. Next.js 16.5 writes regenerated pages to
# .next/server/route-cache, next to the build output, not under .next/cache.
RUN mkdir -p .next/cache .next/server/route-cache && chown node:node .next/cache .next/server/route-cache
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "server.js"]

# End-to-end tests: only what Playwright needs, never the app's source.
FROM mcr.microsoft.com/playwright:v1.66.1-noble AS e2e
WORKDIR /repo
COPY package.json package-lock.json .npmrc ./
RUN --mount=type=cache,target=/root/.npm npm ci --ignore-scripts --no-audit --no-fund
COPY playwright.config.ts tsconfig.json ./
COPY e2e/ e2e/
COPY src/clients/ src/clients/
COPY openapi/ openapi/
CMD ["npx", "playwright", "test"]
