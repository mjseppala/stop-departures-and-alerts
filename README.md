# Stop departures and alerts

A demonstration project, built in December 2026 for a job application: departures and disruption notices for Helsinki tram lines 4 and 9, on a small extract of open timetable data. It is not affiliated with any transport operator and must not be used to plan real journeys.

It shows a Next.js App Router application with tRPC, REST and a GraphQL upstream over use cases in Clean Architecture, its infrastructure for AWS ECS and CloudFront in Terraform, a serverless notice path, a threat model and the GitHub Actions that check all of it. The whole stack runs on a laptop against [AWS Emulator](https://docs.aws.amazon.com/emulator/latest/userguide/) without an AWS account.

## Run it

You need Docker with Compose v2 on x86-64 (checked on an Intel Mac; the emulator image installs AWS's x86-64 package, and Arm is untested). Nothing else is installed, and nothing here reads `~/.aws` or calls AWS.

```bash
./demo.sh up     # build, check, start AWS Emulator, apply Terraform, start the app, run the end-to-end tests
./demo.sh down   # stop and remove every container, volume and generated file
```

What `./demo.sh up` prints, step by step (from a fresh clone on 2026-12-15):

```text
== 1/8 Checks: lint, types, Dependency Rule, unit and contract tests, code generation drift
✔ no dependency violations found (179 modules, 630 dependencies cruised)
arch:selftest ok: the forbidden import in test/arch-fixture was refused
      Tests  166 passed (166)
Generated GraphQL code is up to date (4 files in src/adapters/gateways/timetable-graphql/gql/).
OpenAPI document and generated client types are up to date.
== 2/8 Build: the function bundle, the app image, the upstream timetable service, the emulator image
== 3/8 Start AWS Emulator 1.0.1241 (telemetry off, memory only)
AWS caller account: 000000000000 (AWS Emulator)
== 4/8 Terraform: test, then apply the whole stack to the emulator (fresh state)
Success! 15 passed, 0 failed.
Apply complete! Resources: 61 added, 0 changed, 0 destroyed.
== 5/8 Contract tests of the DynamoDB and SQS adapters against the emulator
      Tests  20 passed (20)
== 6/8 Start the upstream timetable service and the app (the image the ECS task definition is written for)
== 7/8 End-to-end tests (Playwright, against the running container)
  30 passed
== 8/8 Running
Open http://127.0.0.1:3000
```

The script stops at the first step that fails, and it refuses to go on if the AWS caller is any account but the emulator's `000000000000`.

Then open <http://127.0.0.1:3000>. The sign-in names and passwords are generated for each run: the script prints them at the end and writes them to `.state/app.env` (`rider-a`, `rider-b` and `operator`). The script prints its running time at the end (257 s on an 8-core Intel Mac with Docker's caches warm); a first run also downloads the images and packages and builds the emulator image from AWS's package. The end-to-end tests publish a few notices headed "End-to-end test:", one of them with markup to show that it is displayed as text; each ends five minutes after it starts.

### The checks on their own

All tools run in containers built from this repository's `Dockerfile`:

```bash
docker build -q --target dev -t sda-dev:local .
docker run --rm sda-dev:local npm run verify   # lint, types, Dependency Rule and its self-test, unit tests, drift checks
```

## What this shows

| Area | What is here | Where | Checked by |
|---|---|---|---|
| TypeScript, React | Strict TypeScript 6.0.3 everywhere; React 19 Server and Client Components | `tsconfig.json`, `app/`, `src/ui/` | `npm run typecheck` (step 1 of `./demo.sh up`) |
| Next.js App Router | Every page, layout, error and not-found file under `app/`; route handlers for tRPC and REST | `app/` | The end-to-end journeys in `e2e/journeys/` |
| ISR | Stop and line pages prerendered at build: `'use cache'` with `cacheLife('hours')` and `cacheTag('timetable')`, `generateStaticParams`; refreshed on demand by `POST /api/v1/revalidate` (shared secret) calling `revalidateTag('timetable', 'max')` | `app/stops/[id]/page.tsx`, `app/routes/[id]/page.tsx`, `src/adapters/rest/` | `e2e/journeys/revalidate.spec.ts`; the headers below |
| SSR | Departures, saved stops, notices and the operator page rendered for each request inside `<Suspense>` | `app/stops/[id]/departures/page.tsx` | The headers below; `e2e/security/headers.spec.ts` |
| Server Actions | Sign in and out, save and remove a stop, publish a notice; each re-reads the session itself; all work with JavaScript off | `app/_actions/` | `e2e/journeys/saved-stops.spec.ts` (with and without JavaScript), `e2e/security/access-control.spec.ts` |
| Docker | Multi-stage image, non-root user, health check, run read-only with all capabilities dropped; the image the ECS task definition is written for (written to be deployed by digest in AWS; the emulator gets a placeholder digest) | `Dockerfile`, `compose.yaml` | Image size and user below; the `image` job in `.github/workflows/ci.yml` (Trivy scan, SBOM) |
| Node.js back end | The app's server side, the upstream GraphQL service, the two Lambda handlers | `src/`, `upstream-timetable/`, `functions/notices/` | Unit tests (step 1); adapter contract tests against the emulator (step 5) |
| AWS ECS and CloudFront | Hand-written Terraform: Fargate service with circuit breaker, internal load balancer, CloudFront VPC origin with per-path cache behaviours, custom response headers policy, WAF | `infra/modules/web_service/`, `infra/modules/edge/` | `terraform test` and apply to the emulator (step 4); see "What runs where" |
| Terraform | Modules written by hand, an emulator root and an AWS example root, tests with a mocked provider, tflint, Trivy | `infra/` | Step 4; the `terraform` job in `ci.yml` |
| Serverless with infrastructure as code | Queue with dead-letter queue, a function that validates and stores notices, a scheduled function that expires them, a DynamoDB table | `infra/modules/notices/`, `functions/notices/` | `e2e/journeys/notices.spec.ts` (form → queue → function → table → page, in the emulator) |
| REST APIs | `/api/v1` with an OpenAPI 3.1 document, problem-details errors, cursor pagination, an `Idempotency-Key`, bearer tokens; consumed by a client generated from the document | `src/adapters/rest/`, `openapi/openapi.json`, `src/clients/rest/` | `e2e/api/rest-client.spec.ts`; `npm run openapi:check` |
| tRPC | The app's private API: routers, a protected procedure, Zod input and output on every procedure, an error formatter that hides unknown errors, the `queryOptions` API with an optimistic update | `src/adapters/trpc/`, `src/ui/trpc/` | `src/adapters/trpc/routers.test.ts`, `error-format.test.ts` |
| GraphQL back end | The server is a typed client of an upstream GraphQL service: named operations, fragments, generated types, partial answers handled; the upstream is a GraphQL Yoga service whose schema is a hand-written subset of Digitransit's | `src/adapters/gateways/timetable-graphql/`, `upstream-timetable/` | Gateway and contract tests; `npm run codegen:check` |
| Clean Architecture | Domain, use cases, adapters and the framework shell in rings; the inner rings import no package; a named CI step fails when the Dependency Rule is broken | `src/`, `.dependency-cruiser.cjs` | `npm run arch`; `npm run arch:selftest` proves the check refuses a forbidden import |
| Threat modelling (STRIDE) | A data-flow diagram with trust boundaries and a STRIDE-per-element register whose ids are cited by tests | `docs/security/threat-model.md` | `src/test/security/threat-links.test.ts` fails when a mitigated threat has no test |
| OWASP Top 10 | The ten 2025 categories, each with its mitigation and its check; what is only declared in Terraform or not proven is marked so | `docs/security/owasp-top10.md` | `e2e/security/`, `src/test/security/` |
| Playwright | Journeys against the built container, with an axe accessibility scan of every page they visit | `e2e/`, `playwright.config.ts` | Step 7 |
| GitHub Actions | Checks, Terraform, the one command against the emulator, an image scan and SBOM, CodeQL, dependency review and npm audit; every action pinned to a commit, permissions per job, GitHub-hosted runners | `.github/workflows/` | Linted with actionlint and zizmor (no findings); they run on GitHub on every push and pull request |
| Public transport | Departures and disruption notices for two tram lines from a GTFS extract, through a Digitransit-shaped GraphQL schema | `fixture/hsl-trams/`, `upstream-timetable/schema.graphql` | `upstream-timetable/src/*.test.ts` (service days, times past midnight, daylight saving) |

In Next.js 16 terms: **ISR** is a page prerendered at build and refreshed later; in Next.js 16 with Cache Components that is `'use cache'` with `cacheLife` and `cacheTag`, plus `generateStaticParams`, refreshed on demand with `revalidateTag`. **SSR** is a page rendered for each request; here, the part of the page that reads cookies, the clock or uncached data, inside `<Suspense>`.

### The Next.js tells, measured on the running container

`curl -sI` against the running container, 2026-12-15:

```text
GET /stops/HSL:1020444                       (prerendered, ISR)
x-nextjs-cache: HIT
Cache-Control: s-maxage=3600, stale-while-revalidate=82800
  page says: Timetable generated at Tue 15 Dec, 18:31

POST /api/v1/revalidate  (Authorization: Bearer <this run's secret>)   -> 200
POST /api/v1/revalidate  (wrong secret)                                -> 401

GET /stops/HSL:1020444                       first request after
x-nextjs-cache: STALE
GET /stops/HSL:1020444                       next request
x-nextjs-cache: HIT
  page says: Timetable generated at Tue 15 Dec, 18:33

GET /stops/HSL:1020444/departures            (per request, SSR)
x-nextjs-postponed: 1
Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate
```

The page source carries `self.__next_f.push` (React Server Components payload). The image: `docker image ls sda-web:local` → 388 MB; `docker image inspect -f '{{.Config.User}}' sda-web:local` → `node`. `e2e/journeys/revalidate.spec.ts` checks the same sequence on every run.

## What runs where

AWS Emulator answers the AWS APIs on `https://127.0.0.1:9297` inside Docker and keeps everything in memory. It runs Lambda zip functions, queues and tables; it creates ECS services, load balancers and CloudFront distributions but runs no container image behind them, and its CloudFront reaches only origins inside the emulator.

| Part | Where it really runs here | What that proves | What it does not prove |
|---|---|---|---|
| Terraform for the whole stack: network, ECR, ECS service, internal load balancer, CloudFront with a VPC origin, WAF, IAM, the notice path, the GitHub OIDC role | Applied to AWS Emulator by `./demo.sh up` (61 resources); the workflow's end-to-end job runs the same command | The code is complete and AWS-shaped APIs accept every resource and reference; the apply completes | That the service serves traffic: no ECS task runs on the emulator |
| The serverless part: queue with dead-letter queue, two Lambda functions (`nodejs26.x`), DynamoDB table, EventBridge schedule | Executes inside the emulator | A notice travels from the form through the queue and the function to the table and the pages (end-to-end test) | Real Lambda: the emulator runs Node.js handlers in an embedded interpreter |
| The Next.js app | The image the ECS task definition is written for, under Docker Compose beside the emulator, using its table and queue | The image builds, runs read-only as a non-root user, and passes the end-to-end tests | That ECS runs it behind the load balancer |
| CloudFront behaviour | Terraform behaviours and tests of the cache headers the app sends | The app sends what the cache behaviours are written for | Edge caching itself, invalidation, TLS, WAF enforcement |
| IAM, security groups, TLS, WAF | `terraform test` with a mocked provider, tflint and a Trivy configuration scan | The declared properties | Enforcement: the emulator does not evaluate IAM as AWS does, and AWS advises against testing security on it |

## What this does not show

- **Nothing here has been deployed to AWS.** The Terraform has been applied only to AWS Emulator; `infra/envs/aws-example` is validated, never applied. The two Secrets Manager secrets are created empty and would be filled outside Terraform.
- It is an emulator, not AWS: see the table above. The dead-letter queue alarm exists but the emulator does not evaluate metrics, so it never fires here.
- One container: the ISR cache lives in that container. With two or more tasks a revalidation would reach only the one that received it; the fix is a shared `cacheHandler` and `cacheHandlers` (the Next.js example `cache-handler-redis`).
- Not built, by choice: a pipeline job that deploys to real AWS (the OIDC deploy role is in Terraform and tested); static files served through the emulated CloudFront edge (it needs an S3 bucket, which the AWS provider cannot create on the emulator today: `docs/emulator-spike.md`); persisted GraphQL operations; a ZAP baseline scan; build provenance attestations; a Finnish interface.
- The sign-in is a stand-in for an identity provider: three demo users, no registration, reset, MFA or server-side session revocation.
- The Content Security Policy is one static policy with `'unsafe-inline'` scripts on every route: a nonce policy blocks every script under Cache Components (threat model, section 9).
- With JavaScript off, the content of a page's `<Suspense>` parts shows below the main landmark (React leaves streamed content outside it); the forms still work.
- An unknown stop on a prerendered page shows the not-found page with status 200, because its parameters are read inside `<Suspense>`; the REST API answers 404.
- The timetable is one weekday repeated for every day, and the real-time values are simulated.

## Architecture

```mermaid
flowchart TB
  subgraph shell["Frameworks and drivers: app/, src/ui/, src/main/"]
    pages["Pages and layouts"]
    actions["Server Actions"]
    routes["Route handlers: /api/trpc, /api/v1"]
    root["Composition root"]
  end
  subgraph adapters["Interface adapters: src/adapters/"]
    trpc["tRPC routers"]
    rest["REST handlers + OpenAPI"]
    act["Action mappers"]
    pres["Presenters"]
    gw["GraphQL gateway"]
    repo["DynamoDB and SQS adapters"]
  end
  subgraph app["Use cases: src/application/"]
    uc["Use cases + policy"]
    ports["Ports"]
  end
  subgraph domain["Entities: src/domain/"]
    ent["Stops, departures, notices, actors"]
  end
  shell --> adapters --> app --> domain
  gw -. "GraphQL over HTTP" .-> up[("Upstream timetable service")]
  repo -. "AWS SDK" .-> aws[("Queue, function, table")]
```

Solid arrows are source-code imports and point inwards only; dotted arrows are calls at run time. More in [`docs/architecture.md`](docs/architecture.md): the data flow of a published notice and the error mapping per transport.

### One request, end to end

The departures page, `/stops/HSL:1020444/departures`:

1. `app/stops/[id]/departures/page.tsx` renders per request inside `<Suspense>`, validates the id with the shared schema and asks the tRPC procedure `departures.byStop` through the in-process server caller (`src/ui/trpc/server.tsx`); the browser later refreshes the same query over `/api/trpc`.
2. `src/adapters/trpc/` checks the input and output with Zod and calls one use case.
3. `src/application/use-cases/get-departures.ts` authorises through `src/application/policy.ts`, then asks the `TimetableGateway` and `NoticeRepository` ports (`src/application/ports.ts`).
4. `src/adapters/gateways/timetable-graphql/gateway.ts` sends a named, typed GraphQL operation with fragments (types generated from `upstream-timetable/schema.graphql`) through `outbound.ts` (host allow-list, timeout, size cap) to the upstream service, and maps the answer to domain types; `src/adapters/repositories/dynamodb-notices.ts` reads the active notices from DynamoDB.
5. `src/adapters/presenters/` turns the result into a view model (times in Helsinki, "3 min late", "cancelled"), which `src/ui/departure-board.tsx` renders as a table.

The composition root, `src/main/composition-root.ts`, builds every adapter in one function from a validated configuration.

### Who calls what, and why

| Caller | Transport | Why |
|---|---|---|
| Browser code of this app (stop search, saved stops, board refresh) | tRPC, `/api/trpc` | Same repository and deploy: end-to-end types, no contract file to keep in step |
| Server Components, first render | A function call through `src/main/` | Next.js advises against Server Components calling the app's own route handlers |
| Plain HTML forms | Server Actions | Work with JavaScript off |
| Third parties | REST, `/api/v1`, OpenAPI 3.1 | Versioned, language-neutral, cacheable, documented for people outside the team |
| The app's server, to the timetable | GraphQL client | The upstream belongs to someone else and exposes a graph; the gateway selects only what it maps |
| The app's server, to its own data | AWS SDK (DynamoDB, SQS) | The notice path is asynchronous: queue, function, table |

tRPC is the private API; `/api/v1` is the public one. Every transport validates with the shared schema in `src/adapters/contracts/`, calls one use case and maps the result; the use case decides access through `src/application/policy.ts`.

### Where Clean Architecture is relaxed, and why

This is a small application, and full Clean Architecture (Robert C. Martin, "The Clean Architecture", 2012) is more structure than its size needs. I use it to show the pattern, and relaxed it on purpose here:

1. Use cases return their output and the adapter calls the presenter, instead of the use case calling a presenter through an output port. The return form fits tRPC, route handlers and Server Components, which all expect a return value.
2. Server Components are humble views: each page calls one screen function in `src/main/screens.ts` (the departures page calls the same tRPC query the browser then refreshes) and renders the view model.
3. Entities are immutable data types with pure functions, not classes.
4. Some use cases are thin (searching stops is little more than a gateway call). I kept them so every entry point goes through a use case and the rule stays simple.
5. One repository interface per aggregate, not per use case.
6. No dependency-injection container: `src/main/composition-root.ts` builds everything in one function.
7. Validation schemas (Zod) live in the adapters; the inner rings use plain TypeScript types, so they import no package.
8. Next.js caching directives stay in `app/`; use cases do not know they are cached.
9. The top-level folders name the rings, not features. With one small domain the rule is easier to see and check this way; with several domains I would put features first and rings inside each.
10. GraphQL fragments sit with the mapper that reads them, not with React components, because the browser never talks to GraphQL here.

What is not relaxed: `src/domain` and `src/application` import nothing from Next.js, React, tRPC, Zod, GraphQL or the AWS SDK, and CI fails if they do. Try it: add `import 'next/headers'` to any file in `src/domain`, then run `docker build -q --target dev -t sda-dev:local . && docker run --rm sda-dev:local npm run arch`; it reports `domain-imports-nothing-else` and exits with an error.

## Security

- **Threat model**: [`docs/security/threat-model.md`](docs/security/threat-model.md), STRIDE per element of a data-flow diagram with its trust boundaries; every threat has an id, and every mitigated one is cited by a test whose title starts with that id (a test fails when one is not).
- **OWASP Top 10:2025**: [`docs/security/owasp-top10.md`](docs/security/owasp-top10.md), the ten categories with the mitigation, the file and the test that fails when the mitigation is removed; what is only declared is marked so.
- Limits: this is a demonstration; no penetration test or external review has been done; the emulator proves no IAM, network or TLS control. To report a problem: [`SECURITY.md`](SECURITY.md).

## Versions

Checked on the registries on 2026-12-15 and pinned exactly.

| Thing | Version |
|---|---|
| Node.js | 24.24.0 (`node:24.24.0-slim`; the app image's base is pinned by digest) |
| Next.js | 16.5.1, Cache Components on |
| React | 19.3.1 |
| TypeScript | 6.0.3 (7.0 ships no compiler API, which the lint and architecture tools need) |
| tRPC | 11.36.15 with TanStack Query 5.108.7 |
| Zod | 4.6.7 |
| GraphQL | graphql 17.1.0, GraphQL Yoga 6.2.0, GraphQL Code Generator 8.0.0 |
| AWS SDK for JavaScript | 3.1190.0 |
| Vitest / Playwright / axe | 5.1.2 / 1.66.0 / 4.14.1 |
| dependency-cruiser | 18.9.1 |
| Terraform / AWS provider | 1.17.3 / 6.75.0 |
| AWS Emulator | 1.0.1241 (`.emulator-version`) |
| Lambda runtime | `nodejs26.x`, x86-64 |
| tflint / Trivy | 0.66.0 / 0.77.0 |

## How it was built

I chose the subject and the scope, designed the architecture, the infrastructure and the security model, set the rules of the build and reviewed the work. Coding agents (Claude Code) wrote most of the code, under that design and review. Built in December 2026.

Mika Seppälä

## Data and licence

Timetable data: © HSL 2026. Source: Helsinki Region Transport (HSL) open data, GTFS package generated 2026-12-15 (https://www.hsl.fi/en/hsl/open-data), licensed under Creative Commons Attribution 4.0 International (https://creativecommons.org/licenses/by/4.0/). Modified for this demonstration: reduced to tram lines 4 and 9 and one weekday of service, repeated for every day; other files removed; real-time values are simulated.

The GraphQL schema in `upstream-timetable/schema.graphql` is a hand-written subset of the Digitransit routing API's schema (checked 2026-12-15); the live API is one URL and one header away (`SDA_TIMETABLE_GRAPHQL_URL`, `SDA_DIGITRANSIT_KEY`), and nothing here depends on it.

The code is licensed under the [Apache License 2.0](LICENSE). The timetable extract in `fixture/hsl-trams/` is licensed under CC BY 4.0 as its notice says.
