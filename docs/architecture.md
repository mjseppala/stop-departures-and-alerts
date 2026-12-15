# Architecture

Stop departures and disruption notices for Helsinki tram lines 4 and 9, on a small extract of open timetable data. This page says what runs where, how the code depends on itself, who calls what, how a published notice travels, and how errors are mapped.

## What runs where

| Part | In AWS (as written in `infra/`) | Here (laptop and CI) |
|---|---|---|
| Next.js app (pages, tRPC, REST, Server Actions) | ECS Fargate service behind an internal application load balancer, reached through a CloudFront VPC origin | The same image, under Docker Compose, next to AWS Emulator |
| Upstream timetable service (GraphQL) | Someone else's service (the Digitransit routing API in live mode) | A small GraphQL Yoga service in `upstream-timetable/`, seeded from the fixture |
| Notice queue, notice function, notice table, expiry schedule | SQS (with a dead-letter queue), Lambda, DynamoDB, EventBridge | Created by Terraform in AWS Emulator and executed there |
| Network, registry, load balancer, CloudFront, WAF, IAM, GitHub OIDC role | Terraform modules in `infra/modules/` | Applied to AWS Emulator; they carry no traffic there. Properties checked by `terraform test` and a static scanner |

The emulator does not run container images and its CloudFront reaches only origins inside the emulator (`docs/emulator-spike.md`). So the app is tested directly, and the cache headers that the CloudFront behaviours are written for are asserted by tests.

## The rings and the Dependency Rule

```
app/            Next.js shell: pages, route handlers, 'use server' actions            ─┐
src/ui/         React components, tRPC client and server helpers                       ├─ Frameworks and drivers
src/main/       composition root: builds adapters, hands them to use cases            ─┘
     │ imports
     ▼
src/adapters/   contracts (Zod schemas), trpc routers, rest handlers + OpenAPI, action mappers,
                presenters (view models), gateways/timetable-graphql, repositories (DynamoDB, SQS, in-memory),
                session and credentials
     │ imports
     ▼
src/application/ use cases (one file each), ports (interfaces), policy (who may do what), errors
     │ imports
     ▼
src/domain/     entities and pure rules: stops, routes, departures, notices, actors
```

Source code imports point down only. `src/domain` and `src/application` import no package at all: no Next.js, React, tRPC, Zod, GraphQL or AWS SDK. `npm run arch` (dependency-cruiser, `.dependency-cruiser.cjs`) fails the build when any file breaks this, and `npm run arch:selftest` proves the check refuses a deliberately bad file in `test/arch-fixture/`.

## Who calls what, and why

| Caller | Transport | Enters at | Why this transport |
|---|---|---|---|
| Browser code of this app (stop search as you type, saved stops with optimistic removal, board refresh) | tRPC over HTTP, `/api/trpc` | `src/adapters/trpc` | Same repository and deploy, TypeScript on both ends: end-to-end types with no contract file to keep in step |
| Server Components, first render | A function call through the composition root | presenters | Next.js advises against Server Components calling the app's own route handlers |
| Plain HTML forms (sign in, save a stop, publish a notice) | Server Actions | `app/_actions` → `src/adapters/actions` | Work with JavaScript switched off |
| Third parties | REST, `/api/v1`, OpenAPI 3.1 at `/api/v1/openapi.json` | `src/adapters/rest` | Language-neutral, versioned, cacheable, documented for people outside the team. Consumed in this repository by a client generated from the description (`src/clients/rest`) |
| The app's server, to the timetable | GraphQL over HTTP (client) | `src/adapters/gateways/timetable-graphql` | The upstream belongs to someone else and exposes a graph; the gateway selects only the fields it maps |
| The app's server, to the notice store | AWS SDK v3 | `src/adapters/repositories` | DynamoDB for favourites and notices, SQS for publishing |

tRPC is the app's private API; `/api/v1` is the public one. Every transport does three things: validate with the shared schema in `src/adapters/contracts`, call one use case, map the result. Authorisation is decided in `src/application/policy.ts`, called inside every use case, and the transports check the session again before they call it.

## A published notice, end to end

1. An operator submits the form on `/operator/notices` (a Server Action), or a client sends `POST /api/v1/notices` with an `Idempotency-Key`.
2. The transport validates the input, reads the session and calls the use case `publishNotice`.
3. The use case authorises (`notice:publish`, operators only), checks the notice's plausibility rules, gives it an id (derived from the idempotency key when there is one), records an audit event and hands it to the `NoticeQueue` port.
4. The SQS adapter sends it to the notice queue.
5. The notice function (Lambda, `functions/notices/`) receives the batch, validates every message against its schema, and writes each notice with a conditional put, so a repeated message or key never makes a second notice. A message that fails validation is reported as a batch item failure and ends in the dead-letter queue after three tries.
6. Pages and APIs read active notices from the table through the `NoticeRepository` port, per request.
7. An EventBridge schedule runs a second function, `sda-notices-expire`, which deletes notices whose end time has passed.

The function makes no outbound HTTP call (the emulator does not allow one), so it does not tell the app to revalidate anything: notices are read per request, never from a prerendered page.

## Caching

| Route | Rendering | Today's API |
|---|---|---|
| `/stops/[id]`, `/routes/[id]` | Prerendered and revalidated (ISR) | `'use cache'` with `cacheLife` and `cacheTag('timetable')`, `generateStaticParams`; revalidated on demand by `POST /api/v1/revalidate` (shared secret) calling `revalidateTag('timetable', 'max')` |
| `/stops/[id]/departures`, `/saved`, `/notices`, `/operator/notices` | Rendered per request (SSR) | Reads cookies, the clock or uncached data inside `<Suspense>`; no `'use cache'` on the path |
| `/_next/static/*` | Static, immutable | Served by the app; CloudFront behaviour with the managed `CachingOptimized` policy |

One container holds its own ISR cache. With two or more tasks, a revalidation would reach only the task that received it; the fix is a shared `cacheHandler` and `cacheHandlers` (Next.js `examples/cache-handler-redis`). The Terraform runs one task.

## Errors

| Raised | tRPC | REST (`application/problem+json`) | Server Action | Page |
|---|---|---|---|---|
| Invalid input (schema) | `BAD_REQUEST` with field errors | 400, `errors` by field | Field errors in the form state, values kept | 404 for a malformed id |
| `DomainError` (a rule) | `BAD_REQUEST` with the field name | 422 | Field error | — |
| `UnauthenticatedError` | `UNAUTHORIZED` | 401 | Redirect to `/sign-in` | Redirect to `/sign-in` |
| `ForbiddenError` | `FORBIDDEN` | 403 | Form error "not allowed" | `forbidden` page (403) |
| `NotFoundError` (also another user's object) | `NOT_FOUND` | 404 | Form error | `notFound()` (404) |
| `RateLimitedError` | `TOO_MANY_REQUESTS` | 429 with `Retry-After` | Form error | — |
| `UpstreamUnavailableError` | `SERVICE_UNAVAILABLE` | 503 | Form error | The page says the timetable is unavailable |
| Anything else | `INTERNAL_SERVER_ERROR`, generic message | 500, generic `detail` | Generic form error | `error.tsx` with a generic message |

An unknown error's message and stack are logged on the server with a request id and never sent to a client.
