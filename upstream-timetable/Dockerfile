# The upstream timetable service. Build context: the repository root (compose.yaml, service `upstream`).
# Runs with read_only: true and cap_drop: ALL: it only reads its bundle, the schema and the fixture.

FROM node:24.24.0-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS deps
WORKDIR /w
COPY package.json package-lock.json .npmrc ./
RUN npm ci --ignore-scripts --no-audit --no-fund

FROM deps AS build
COPY upstream-timetable/src upstream-timetable/src
# One ESM file; the banner gives bundled CommonJS dependencies a working `require`.
RUN npx esbuild upstream-timetable/src/server.ts --bundle --platform=node --format=esm --target=node24 \
      --banner:js="import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" \
      --outfile=dist/server.mjs

FROM node:24.24.0-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8
WORKDIR /app
ENV NODE_ENV=production PORT=4000
COPY --from=build /w/dist/server.mjs ./server.mjs
COPY upstream-timetable/schema.graphql upstream-timetable/schema.graphql
COPY fixture/hsl-trams fixture/hsl-trams
USER node
EXPOSE 4000
HEALTHCHECK --interval=5s --timeout=3s --start-period=5s --retries=5 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server.mjs"]
