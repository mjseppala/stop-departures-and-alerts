# Threat model

STRIDE per element, written before the security code (first version 2026-12-15) and kept beside it. Its structure follows the four questions of the Threat Modeling Manifesto: what are we working on, what can go wrong, what are we going to do about it, did we do a good enough job.

## 1. Scope

In scope: the Next.js app and its four entry styles (pages, Server Actions, tRPC, REST), the upstream timetable service as this app consumes it, the notice path (queue, function, table, schedule), the container image, the Terraform in `infra/` and the GitHub Actions workflows.

Out of scope: AWS's side of the shared-responsibility line; the upstream operator's own systems; the people's devices. This is a demonstration: it has no real users, and its sign-in is a stand-in for an organisation's identity provider (section 9).

## 2. System and assumptions

- Timetable data is public. User data is small: which stops a rider has saved. Operators publish disruption notices that every visitor sees.
- In AWS the app would sit behind CloudFront and an internal load balancer; here it runs under Docker Compose and nothing in front of it is exercised (`docs/architecture.md`).
- Secrets (session key, revalidation secret, demo passwords) are generated per run by `demo.sh` into `.state/`, which git ignores. In AWS they would come from Secrets Manager through the task definition's `secrets`.

## 3. Assets

| Asset | What protecting it means |
|---|---|
| Saved stops of each rider | Only the owner reads or changes them (confidentiality, integrity) |
| Disruption notices | Only operators publish them; their text cannot run as code in a visitor's browser (integrity) |
| Session signing key, revalidation secret | Never leave the server (confidentiality) |
| Availability of departures pages | A slow upstream or a large request does not hang the app |
| The build and deploy path | What runs is what was reviewed (integrity) |

## 4. Actors and trust levels

| Actor | Trust |
|---|---|
| Visitor (anonymous) | None. Reads timetables and notices |
| Rider (signed in) | Owns saved stops |
| Operator (signed in) | May publish notices |
| Third-party client of `/api/v1` | Same as visitor, or as the user whose token it presents |
| Upstream timetable service | Semi-trusted data source: its answers are validated |
| GitHub Actions | Builds and tests; holds no cloud keys |

## 5. Data flow and trust boundaries

```mermaid
flowchart LR
  subgraph Internet["Boundary 1: internet"]
    V[E1 Visitor / rider / operator browser]
    T[E2 Third-party REST client]
  end
  subgraph Edge["Boundary 2: edge (AWS design only)"]
    CF[P1 CloudFront + WAF]
  end
  subgraph Private["Boundary 3: private network"]
    ALB[P2 Internal load balancer]
    APP[P3 Next.js app container]
  end
  subgraph Data["Boundary 4: AWS service identity"]
    Q[(D1 Notice queue + DLQ)]
    F[P4 Notice function]
    DB[(D2 Table: favourites, notices)]
    S[P5 Expiry schedule]
    L[(D3 Logs)]
  end
  subgraph Upstream["Boundary 5: outbound"]
    U[E3 Upstream timetable GraphQL]
  end
  subgraph Pipeline["Boundary 6: CI/CD"]
    GH[P6 GitHub Actions]
  end
  V -->|F1 HTTPS pages, actions, tRPC| CF
  T -->|F2 HTTPS /api/v1| CF
  CF -->|F3 VPC origin| ALB --> APP
  APP -->|F4 GraphQL over HTTP| U
  APP -->|F5 SendMessage| Q --> F
  F -->|F6 conditional put| DB
  S --> F
  APP -->|F7 query, put, delete| DB
  APP --> L
  F --> L
  GH -->|F8 build, test, terraform| APP
```

Elements: E1–E3 external entities, P1–P6 processes, D1–D3 data stores, F1–F8 data flows.

## 6. Entry points

The inventory test (`src/test/security/entry-points.test.ts`) derives the list from the source tree: every `app/**/route.ts`, every `app/**/page.tsx`, every exported function of a `'use server'` file and every tRPC procedure. It fails when one is missing from this table. Where access is decided: always in the use case (`src/application/policy.ts`); the column "Checked again" names the transport's own early check.

| Entry point | Kind | Audience | Checked again |
|---|---|---|---|
| `/`, `/routes/[id]`, `/stops/[id]`, `/accessibility`, `/robots.txt` | Pages (prerendered; `/routes/[id]` and `/stops/[id]` revalidated on demand) | Public | — |
| `/stops/[id]/departures`, `/notices` | Pages (per request) | Public; the save form shows only when signed in | — |
| `/sign-in` | Page + Server Actions `signIn`, `signOut` | Public | `signIn`: rate limit per name and per client |
| `/saved` | Page + Server Action `removeStop`; `saveStop` is the form on `/stops/[id]/departures` | Rider, operator | Session read per request |
| `/operator/notices` | Page + Server Action `publishNotice` | Operator | The page hides the form from others; the action's use case refuses (403 state) |
| `/api/trpc/*` | tRPC: `stops.search`, `departures.byStop`, `notices.active`, `session.me` (public); `favourites.list`, `favourites.add`, `favourites.remove` (signed in). No procedure publishes. | Mixed | `protectedProcedure` answers 401 early |
| `/api/v1/stops`, `/api/v1/stops/{id}`, `/api/v1/stops/{id}/departures`, `/api/v1/notices` (GET), `/api/v1/notices/{id}` (GET), `/api/v1/openapi.json` | REST | Public | — |
| `/api/v1/tokens` (POST) | REST | Public (rate limited) | Same limiter as `signIn` |
| `/api/v1/me/favourites` (GET), `/api/v1/me/favourites/{stopId}` (PUT, DELETE) | REST | Signed in (bearer token only, never the cookie) | Bearer token verified per request |
| `/api/v1/notices` (POST) | REST | Operator (bearer token) | Bearer token verified per request |
| `/api/v1/revalidate` (POST) | REST | Internal (shared secret, compared in constant time) | — |
| `/api/health` | REST | Internal (liveness; touches no store) | — |
| Notice queue messages | Queue consumer (`functions/notices/handler.ts`) | Internal | Every message validated |
| Expiry schedule | EventBridge → `functions/notices/expire.ts` | Internal | — |
| Pull request, push to main, weekly schedule | Workflow triggers | Repository writers | — |

## 7. Method

STRIDE per element: each numbered element is asked only the letters that apply to its type (external entity: S, R; process: all six; data store: T, R, I, D; data flow: T, I, D). Risk is likelihood/impact, each high (H), medium (M) or low (L). Each threat gets one response: mitigate, eliminate, transfer or accept.

## 8. Register

Proof names a test file; every test that proves a threat starts its title with the threat's id. `src/test/security/threat-links.test.ts` fails when a threat marked Mitigate has no test that cites it.

| Id | STRIDE | Element | Threat | Risk | Response and mitigation | Proof | OWASP 2025 |
|---|---|---|---|---|---|---|---|
| TM-S-01 | Spoofing | P3 app (session) | A forged, altered or expired session cookie or bearer token is accepted as a user. | M/H | Mitigate: HS256 token signed with a per-run 32-byte key (`jose`, algorithm pinned), 8-hour expiry; cookie `HttpOnly`, `Secure`, `SameSite=Lax`, path `/`; payload is user id and role only, both validated; verified on every request; any failure is the anonymous actor. | `src/adapters/session/session.test.ts`; `e2e/security/auth.spec.ts` | A07 |
| TM-S-02 | Spoofing | P3 app (sign-in) | Password guessing against `signIn` or `/api/v1/tokens`. | M/M | Mitigate: one uniform error for unknown user and wrong password; scrypt-hashed passwords compared in constant time; a fixed-window limit of 5 attempts a minute per client and per name (client first). Accept: the limiter is in memory, per container (section 9). | `src/application/use-cases/sign-in.test.ts`; `src/adapters/session/rate-limiter.test.ts`; `src/adapters/rest/handlers.test.ts`; `e2e/security/auth.spec.ts` | A07 |
| TM-S-03 | Spoofing | F4 to E3 | The app is pointed at, or redirected to, something that is not the configured upstream (SSRF, false timetable data). | L/M | Mitigate: one outbound module with a host allow-list, https except loopback, no credentials in the URL, redirects refused, a timeout and a size cap; no user-supplied URL is ever fetched; responses validated before mapping. | `src/adapters/gateways/timetable-graphql/outbound.test.ts` | A01 |
| TM-T-01 | Tampering | P6 pipeline | A compromised action or dependency alters the build. | M/H | Mitigate: actions pinned to full commit hashes; `permissions` on every workflow and job; no `pull_request_target`; `npm ci` from the lock file; dependency review on pull requests; `npm audit`; actionlint and zizmor; no cloud keys in the pipeline. The first three are checked locally; the rest are jobs that run on GitHub only. | `src/test/security/workflows.test.ts`; the jobs `dependency-review`, `npm-audit`, `actionlint`, `zizmor` in `.github/workflows/security.yml` and `.github/workflows/lint-workflows.yml` | A03, A08 |
| TM-T-02 | Tampering | D1 queue → P4 function | A malformed, oversized or forged message writes a bad notice, or a repeated message writes two. | M/M | Mitigate: the function validates every message (size, shape, lengths, known lines, time window) and reports failures for the dead-letter queue; conditional put on the notice id. | `functions/notices/handler.test.ts`; `src/adapters/repositories/notice-queue.contract.test.ts` (against the emulator); `infra/tests/notices.tftest.hcl` | A08, A05 |
| TM-R-01 | Repudiation | P3 app | An operator publishes a notice and later denies it, or a refused attempt leaves no trace. | L/M | Mitigate: one structured audit event per state-changing action and per refusal (time, request id, action, outcome, actor, target) with secret-looking fields redacted and line breaks kept inside the JSON string. | `src/adapters/logging/audit-log.test.ts`; `src/application/use-cases/publish-notice.test.ts` | A09 |
| TM-I-01 | Information disclosure | D2 favourites via P3 | Rider B reads or deletes rider A's saved stops by changing an id in REST, tRPC or a Server Action. | H/M | Mitigate: favourites are keyed by the session's user id inside the use case and the table key, never by an id from the request; another user's object answers 404. | `src/application/use-cases/favourites.test.ts`; `src/adapters/repositories/favourites.contract.test.ts`; `e2e/security/access-control.spec.ts` (all three entry styles) | A01 |
| TM-I-02 | Information disclosure | P3 pages (XSS) | Markup in a notice's text runs in a visitor's browser. | M/H | Mitigate: React escapes every text it renders; `dangerouslySetInnerHTML` is banned by lint. The static Content Security Policy is a partial second layer only: it blocks scripts from other origins, plugins, framing and `<base>` changes, but with `'unsafe-inline'` scripts it does not block an injected inline script or event handler (section 9). | `e2e/security/xss.spec.ts`; the lint rule in `eslint.config.mjs` | A05 |
| TM-I-03 | Information disclosure | P3 → browser | A server secret reaches the browser. | L/H | Mitigate: secrets are read only on the server (`server-only` modules in `src/main`); no `NEXT_PUBLIC_` variables; nothing secret is passed to a client component. | `e2e/security/secrets.spec.ts` (the run's session key and revalidation secret are absent from every page's HTML, which carries the client components' props, and from every client chunk) | A04 |
| TM-I-04 | Information disclosure | P1 CloudFront cache | A personalised response is cached and served to someone else. | M/M | Mitigate: personal APIs send `private, no-store`, per-request pages `private, no-cache, no-store, …`; the CloudFront design caches only prerendered timetable pages and static files, with no cookie in any cache key (declared in Terraform, checked statically). | `e2e/security/headers.spec.ts`; `infra/tests/edge.tftest.hcl` | A01, A02 |
| TM-I-05 | Information disclosure | P3 errors | An unknown error's message or stack reaches a client. | M/M | Mitigate: one error mapping per transport with a generic message for unknown errors (REST problem details, tRPC error formatter, Server Action form state); `error.tsx` and `global-error.tsx`; no `X-Powered-By`. | `src/adapters/rest/problem.test.ts`; `src/adapters/trpc/error-format.test.ts`; `src/adapters/actions/form-state.test.ts`; `e2e/security/headers.spec.ts` | A10, A02 |
| TM-D-01 | Denial of service | F4 upstream | A slow or failing upstream hangs the departures page. | M/M | Mitigate: timeout on every upstream call; `UpstreamUnavailableError` mapped to 503 and a message on the page; partial data shown as partial. | `src/adapters/gateways/timetable-graphql/gateway.test.ts` | A10 |
| TM-D-02 | Denial of service | P3 inputs | Very large page sizes, bodies or texts tie up the container; a flood of sign-in names fills memory; an exception in a permission check lets a request through. | M/M | Mitigate: hard limits in the schemas (page size, text lengths, body size); the limiter's key table is bounded: when full it evicts the oldest window still under budget, never a throttled one, and refuses if every window is throttled; the policy denies on any exception. | `src/adapters/contracts/limits.test.ts`; `src/adapters/rest/handlers.test.ts`; `src/adapters/session/rate-limiter.test.ts`; `src/application/policy.test.ts` | A10, A06 |
| TM-E-01 | Elevation of privilege | P3 operator actions | A rider calls the operator-only action directly (Server Action, tRPC, REST), skipping the page. | M/H | Mitigate: the role check is inside the use case through `src/application/policy.ts`, deny by default; pages never decide access (there is no `proxy.ts`); tRPC has no publish procedure; every new entry point must be classified in section 6. | `src/application/use-cases/publish-notice.test.ts`; `src/application/policy.test.ts`; `e2e/security/access-control.spec.ts`; `src/test/security/entry-points.test.ts` | A01 |
| TM-E-02 | Elevation of privilege | F1 state-changing requests | A cross-site request makes a signed-in user's browser save, delete or publish. | M/M | Mitigate: Server Actions are POST-only and Next.js refuses one whose `Origin` names another host; `SameSite=Lax` cookie (a cross-site POST carries no session); REST writes need a bearer token and never read the cookie. | `src/adapters/rest/handlers.test.ts`; `e2e/security/access-control.spec.ts`; `e2e/security/auth.spec.ts` | A01 |
| TM-I-06 | Information disclosure | P2 load balancer | Requests reach the load balancer directly, bypassing CloudFront and its WAF. | L/M | Mitigate in Terraform: internal load balancer reached through a CloudFront VPC origin; its security group admits only the CloudFront origin-facing prefix list. Checked statically only; not provable on the emulator. | `infra/tests/web_service.tftest.hcl` (plan-level assertions) | A02 |
| TM-E-03 | Elevation of privilege | P4 function role, P3 task role | A role broader than its one table and one queue. | L/H | Mitigate in Terraform: one role per function and per task, actions listed, resources by ARN; `*` only for the three actions AWS gives no resource-level permission (`ecr:GetAuthorizationToken`, `xray:PutTraceSegments`, `xray:PutTelemetryRecords`), and the tests allow it for exactly those. Checked statically only: the emulator does not evaluate IAM. | `infra/tests/notices.tftest.hcl`; `infra/tests/web_service.tftest.hcl`; Trivy config scan in `.github/workflows/ci.yml` | A01, A02 |

## 9. Accepted risks and limits of this demo

- **The emulator proves no IAM, network, WAF or TLS control.** Those are declared in Terraform and checked by `terraform test` (plan-level assertions with a mocked provider) and a static scanner only.
- **Sign-in is a stand-in.** Three demo identities with passwords generated per run; no registration, reset, MFA or lockout. Production would delegate to the organisation's identity provider through OIDC.
- **No server-side session revocation.** The session is a stateless signed token. Signing out deletes the cookie in that browser, but a copy of the token stays valid until it expires (8 hours). Production would keep a server-side session or a revocation list, or use the identity provider's short-lived tokens.
- **The rate limiter is in memory and per container**, and with no trusted proxy in front (local, CI) every caller shares one client budget. Its key table holds at most 10,000 windows; if it fills with throttled windows inside one minute it refuses new callers until windows reset (it fails closed rather than let a flood reset a throttled window). Production would add a rate-based rule at the edge (declared in `infra/modules/edge`).
- **One static Content Security Policy with `'unsafe-inline'` scripts, on every route.** A nonce policy was built and tried on the per-request pages: it blocked all of their scripts, because with Cache Components even a per-request page is served from a prerendered static shell whose inline scripts carry no nonce (the Next.js guide says a nonce policy disables static rendering and that Partial Prerendering "is incompatible" with it; the prerendered ISR pages could never carry one). So `next.config.ts` sends the guide's "without nonces" policy everywhere. What it still gives: no scripts or connections to other origins, no plugins (`object-src 'none'`), no framing (`frame-ancestors 'none'`), no `<base>` or form target changes. What it does not give: an injected inline `<script>` or event handler (`onerror=…`) would run. The defence against cross-site scripting is therefore React's escaping and the lint ban on raw HTML (TM-I-02), and the e2e test proves the escaping, not the policy. The experimental hash-based option (`experimental.sri`) was not adopted.
- **Plain HTTP between CloudFront and the load balancer.** The origin hop inside the VPC origin is HTTP (`origin_protocol_policy = "http-only"`, an HTTP listener), because the demo has no domain and so no certificate for the load balancer. Production would use an HTTPS listener with an ACM certificate and `https-only` to the origin.
- **Server Action requests without an `Origin` header are accepted** by Next.js's origin check. Browsers send `Origin` on every cross-site POST, so the check covers the browser case (TM-E-02); a non-browser client has no victim's cookie to borrow.
- **Without JavaScript, streamed content is shown after `<main>`.** Per-request pages stream their content inside `<Suspense>`; React needs a script to move it into place. A `<noscript>` style in `app/layout.tsx` shows it between the main area and the footer, so the forms work with JavaScript off, but that content then sits outside the `main` landmark. The axe scans run with JavaScript on.

## 10. Traceability

`docs/security/owasp-top10.md` lists, per OWASP Top 10:2025 category, the threat ids above and their tests. `src/test/security/threat-links.test.ts` fails when a threat marked Mitigate is cited by no test title, or when a proof file named in section 8 does not exist.

## 11. Review log

| Date | What changed | Re-checked |
|---|---|---|
| 2026-12-15 | First version, before the security code | — |
| 2026-12-15 | Updated to the code as built: entry points from the source tree (adds `GET /api/v1/notices/{id}`, `session.me`, the expiry schedule; no `proxy.ts` exists); one static CSP on every route, moved to section 9 with its reason, and TM-I-02 limited to what that policy gives; stateless sessions (no revocation) and the no-JavaScript layout added to section 9; the rate limiter's bounded key table added to TM-D-02; proof paths that exist. | Every register row against its code and test; each mitigation broken once and its named test seen red, then restored (table in `owasp-top10.md`, "Each mitigation broken once"); `entry-points.test.ts` and `threat-links.test.ts` green; `./demo.sh up` green from a clean state. |

## 12. How to change this model

A pull request that adds an entry point, a data store, an external dependency, a role or a trust boundary updates this file in the same pull request. The entry-point inventory test and the threat-link test fail when code and document drift apart.

## 13. Why STRIDE

STRIDE maps one to one onto the security properties (authentication, integrity, non-repudiation, confidentiality, availability, authorisation), and applied per element of the diagram it gives a finite checklist whose coverage can be shown. PASTA and OCTAVE are organisation-scale processes; LINDDUN would be the addition if the system held more personal data than a saved stop.
