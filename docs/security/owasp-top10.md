# OWASP Top 10:2025 in this demo

The ten categories of the [OWASP Top 10:2025](https://top10.owasp.org/2025) (list checked on that page on 2026-12-15), and for each: how the risk shows up in this application, what the code does about it, where, which automated check goes red when that mitigation is removed, and the threat ids of `threat-model.md`. Three kinds of evidence appear below, and they are kept apart:

- **Tested**: a Vitest or Playwright test that runs in `./demo.sh up` and was seen red when the mitigation was removed (table at the end).
- **Static**: declared in Terraform or a workflow and checked by `terraform test` (plan-level, mocked provider) or by reading the files. AWS Emulator does not evaluate IAM, network rules, WAF or TLS, so these say what is written, not that AWS enforces it.
- **Not proven**: no automated check exists. Said plainly.

An automated test or scan finds only some problems. This page lists mitigations and their checks; it is not a statement that the demo has no vulnerabilities.

## A01:2025 - Broken Access Control

| | |
|---|---|
| How it shows up | A rider changes a stop id to read or delete another rider's saved stop; a rider calls the operator-only publish directly (REST, tRPC or the Server Action) instead of through the page; a cross-site page makes a signed-in browser write; the server is pointed at an attacker's URL (SSRF); a personal response is cached for others. |
| Mitigation | One policy layer (`src/application/policy.ts`), deny by default, called inside every use case; favourites keyed by the session's user id in the use case and the table key, another user's object answers 404; tRPC has no publish procedure; REST writes take only a bearer token, never the cookie; Server Actions refuse a foreign `Origin` (Next.js) and the cookie is `SameSite=Lax`; one outbound module with a host allow-list and no redirects; `private, no-store` on personal responses. |
| Tested | `e2e/security/access-control.spec.ts` (one table of cases on REST, tRPC and Server Actions: anonymous, wrong owner, wrong role, cookie-only REST write, cross-site `Origin`); `src/application/policy.test.ts`; `src/application/use-cases/publish-notice.test.ts`; `src/adapters/rest/handlers.test.ts`; `src/adapters/gateways/timetable-graphql/outbound.test.ts`; `e2e/security/headers.spec.ts` (exact `Cache-Control` per route type); `src/test/security/entry-points.test.ts` (a new route handler, page, Server Action or tRPC procedure fails until it is classified). |
| Static | CloudFront caches only prerendered timetable pages and static files, no cookie in a cache key: `infra/tests/edge.tftest.hcl`. |
| Not proven | That rider data is private at the CloudFront layer in AWS (the emulator's CloudFront carries no app traffic; the origin's headers are tested instead). |
| Threats | TM-I-01, TM-E-01, TM-E-02, TM-S-03, TM-I-04 |

## A02:2025 - Security Misconfiguration

| | |
|---|---|
| How it shows up | Missing security headers or a loose Content Security Policy; framework banner and stack traces shown; the load balancer reachable without CloudFront; a container running as root. |
| Mitigation | `next.config.ts`: one static CSP on every route (`default-src 'self'`, `script-src 'self' 'unsafe-inline'`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`), `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options: DENY`, HSTS, `poweredByHeader: false`. The CSP's `'unsafe-inline'` scripts are an accepted risk: a nonce policy blocks every script under Cache Components (threat model, section 9). Compose runs the app read-only, with all capabilities dropped and `no-new-privileges`. The image runs as user `node`. Terraform: internal load balancer behind a CloudFront VPC origin, custom response-headers policy. |
| Tested | `e2e/security/headers.spec.ts`: the exact CSP and header set on an ISR page, a per-request page, a signed-in page, a REST timetable read, a REST personal read, a tRPC read and health; no `X-Powered-By`; a forced error gives a generic body. |
| Static | `infra/tests/web_service.tftest.hcl` (internal load balancer, CloudFront-only security group, hardened task definition); `infra/tests/edge.tftest.hcl` (custom security headers policy, WAF). Trivy config scan and the image job's "must not be root" check run in `.github/workflows/ci.yml` on GitHub only. |
| Not proven | `productionBrowserSourceMaps: false` and the Compose hardening (`read_only`, `cap_drop`) have no test. |
| Threats | TM-I-04, TM-I-05, TM-I-06 |

## A03:2025 - Software Supply Chain Failures

| | |
|---|---|
| How it shows up | A compromised GitHub Action or npm package alters the build or steals a token; an unpinned base image changes under the build. |
| Mitigation | Every action pinned to a full commit hash; `permissions` on every workflow and job; no `pull_request_target`; `npm ci` from the lock file with `--ignore-scripts` in the image; exact versions in `package.json`; the app image's and the upstream image's base pinned by digest (the Playwright, emulator, AWS CLI and Terraform tool images are pinned by tag only); Dependabot for npm, Actions, Docker and Terraform; dependency review, `npm audit --audit-level=high --omit=dev`, `npm audit signatures`, actionlint, zizmor, CodeQL, Trivy image scan and an SBOM in the workflows. The image scan fails on CRITICAL findings; one is accepted in `.trivyignore` with its reason (CVE-2023-45853, zlib's minizip, which the Debian base does not ship and marks will-not-fix). |
| Tested | `src/test/security/workflows.test.ts` (pinning, permissions, no `pull_request_target`). |
| Static | The jobs in `.github/workflows/security.yml`, `ci.yml` and `lint-workflows.yml` run only on GitHub, on every push and pull request (see the repository's Actions tab), not in `./demo.sh up`. |
| Not proven | That the dependency tree has no known vulnerability today (only the GitHub jobs would show it). |
| Threats | TM-T-01 |

## A04:2025 - Cryptographic Failures

| | |
|---|---|
| How it shows up | A guessable or leaked session key; plaintext passwords; a secret shipped to the browser; a session cookie sent over plain HTTP. |
| Mitigation | Session key: 32 random bytes per run (`demo.sh`), validated at start-up (`src/main/config.ts`), HS256 with the algorithm pinned (`jose`). Demo passwords generated per run, stored only as scrypt hashes, compared in constant time. Secrets read only in `server-only` modules; nothing secret passed to a client component. Cookie `Secure`; HSTS. In the AWS design: CloudFront redirects HTTP to HTTPS, secrets come from Secrets Manager. |
| Tested | `e2e/security/secrets.spec.ts` (the run's session key and revalidation secret appear in no page's HTML and no client chunk); `src/adapters/session/session.test.ts` (no plaintext password kept; tokens with another key refused); `src/main/config.test.ts` (start-up fails closed on a missing or short secret); `e2e/security/auth.spec.ts` (cookie `Secure`). |
| Static | `infra/tests/edge.tftest.hcl` (every behaviour redirects to HTTPS); `infra/tests/notices.tftest.hcl` (table encrypted). |
| Not proven | TLS itself: the demo runs over plain HTTP on 127.0.0.1. |
| Threats | TM-S-01, TM-I-03 |

## A05:2025 - Injection

| | |
|---|---|
| How it shows up | Markup in a notice's text runs in a visitor's browser (cross-site scripting); an unvalidated value reaches a query, a message or a redirect. |
| Mitigation | React escapes all rendered text; `dangerouslySetInnerHTML` is a lint error (`eslint.config.mjs`); schemas (Zod) at every boundary: REST, tRPC, Server Actions, environment, upstream responses; the notice function validates every queue message by hand; DynamoDB calls use expression values, never built strings; the sign-in `next` path is checked against a same-site pattern. The CSP does not stop an injected inline script (accepted risk, threat model section 9). |
| Tested | `e2e/security/xss.spec.ts` (an operator's notice containing `<img src=x onerror=alert(1)>` and `<script>` renders as text, no dialog); `functions/notices/handler.test.ts`; `src/adapters/contracts/limits.test.ts`. The lint rule was checked by linting a file that uses `dangerouslySetInnerHTML` (error `no-restricted-syntax`). |
| Not proven | "Never built strings" for DynamoDB is a code-review fact; no test enforces it. |
| Threats | TM-I-02, TM-T-02 |

## A06:2025 - Insecure Design

| | |
|---|---|
| How it shows up | Controls never designed in: no ownership rule, no limits, trust in a queue message or an upstream answer, one role for everything. |
| Mitigation | The STRIDE threat model written before the security code and kept with it (`threat-model.md`); ownership and roles in the use cases; plausibility rules for notices in the domain (`src/domain/notice.ts`); hard limits on page size, text and body length; a dead-letter queue for bad messages. |
| Tested | `src/test/security/threat-links.test.ts` (every threat marked Mitigate is cited by a test title, every proof file exists); `src/test/security/entry-points.test.ts`; `src/application/use-cases/publish-notice.test.ts` (unknown line, implausible window); `src/adapters/contracts/limits.test.ts`; `src/adapters/rest/handlers.test.ts` (page size and body limits). |
| Threats | TM-D-02, TM-T-02, and the register as a whole |

## A07:2025 - Authentication Failures

| | |
|---|---|
| How it shows up | A forged or altered token accepted; password guessing; an error that tells a valid name from a wrong password; a session that sign-out does not end. |
| Mitigation | Signed tokens verified on every request, any failure is anonymous; one error text for unknown name and wrong password; 5 attempts a minute per client and per name, the client budget first, the key table bounded and failing closed; cookie `HttpOnly`, `Secure`, `SameSite=Lax`; sign-out deletes the cookie; no registration, reset or default passwords (generated per run, never committed). |
| Tested | `src/adapters/session/session.test.ts`; `src/adapters/session/rate-limiter.test.ts`; `src/application/use-cases/sign-in.test.ts`; `src/adapters/rest/handlers.test.ts`; `e2e/security/auth.spec.ts` (cookie flags, tampered and forged cookies treated as signed out, the same error text, sign-out clears the cookie). |
| Not proven | Server-side revocation does not exist: a copied token stays valid until it expires (8 hours) after sign-out. Accepted for a demo (threat model, section 9). No MFA. |
| Threats | TM-S-01, TM-S-02 |

## A08:2025 - Software or Data Integrity Failures

| | |
|---|---|
| How it shows up | The notice function writes whatever a queue message says, or writes a repeated message twice; a deployment runs an image other than the one built; a tampered action runs in the pipeline. |
| Mitigation | Every message validated (size, shape, known lines, time window), failures reported for the dead-letter queue; conditional put on the notice id, ids derived from the `Idempotency-Key`; the task definition names the image by digest; the registry's tags are immutable; actions pinned. |
| Tested | `functions/notices/handler.test.ts`; `src/adapters/repositories/notice-queue.contract.test.ts` (against the emulator: the same notice twice is stored once); `e2e/api/rest-client.spec.ts` (the same `Idempotency-Key` twice gives the same id); `src/test/security/workflows.test.ts`. |
| Static | `infra/tests/web_service.tftest.hcl` (image by digest, a tag refused); `infra/tests/ecr.tftest.hcl` (immutable, scanned); `infra/tests/notices.tftest.hcl` (dead-letter queue with an alarm, partial batch responses). |
| Not proven | Build provenance and its verification before a deploy: there is no deploy workflow. |
| Threats | TM-T-01, TM-T-02 |

## A09:2025 - Security Logging and Alerting Failures

| | |
|---|---|
| How it shows up | A publish or a refused attempt leaves no trace; a log line carries a cookie or a token; a line break in input forges a second entry; nobody is told when messages fail. |
| Mitigation | One JSON audit event per state-changing action and per refusal (time, request id, action, outcome, actor, target); secret-looking keys redacted at any depth; line breaks kept inside the JSON string; unknown errors logged with the request id. In Terraform: log groups with retention, an alarm on the dead-letter queue. |
| Tested | `src/adapters/logging/audit-log.test.ts`; `src/application/use-cases/publish-notice.test.ts` (refusal audited). |
| Static | `infra/tests/notices.tftest.hcl` (dead-letter alarm). |
| Not proven | Alerting on refusals or failed sign-ins is not built; nothing reads the logs in this demo. |
| Threats | TM-R-01 |

## A10:2025 - Mishandling of Exceptional Conditions

| | |
|---|---|
| How it shows up | A slow upstream hangs the page; an unknown error's message or stack reaches the client; an exception inside a permission check lets a request through; unlimited input. |
| Mitigation | A timeout and a size cap on every upstream call, `UpstreamUnavailableError` mapped to 503 and a message; one error mapping per transport with a generic text for anything unknown (REST problem details, tRPC error formatter, Server Action form state, `error.tsx`, `global-error.tsx`); the policy denies on any exception; schema limits; the sign-in limiter fails closed when its table is full of throttled windows. |
| Tested | `src/adapters/gateways/timetable-graphql/gateway.test.ts`; `src/adapters/rest/problem.test.ts`; `src/adapters/trpc/error-format.test.ts`; `src/adapters/actions/form-state.test.ts`; `src/application/policy.test.ts`; `src/adapters/session/rate-limiter.test.ts`; `e2e/security/headers.spec.ts` (a forced page error and a forced tRPC error give generic bodies). |
| Threats | TM-I-05, TM-D-01, TM-D-02 |

## Each mitigation broken once (2026-12-15)

Each change below was made, the named test run and seen red, and the file restored byte for byte (checked with `cmp` and `git diff`). Unit and glue tests ran one break at a time; the app-level breaks marked "e2e" were built into one image together and the security end-to-end suite run against it.

| Mitigation | Change made | Test | Red output | Threat |
|---|---|---|---|---|
| Owner key | Favourite table key ignores the user id (`USER#shared`) | e2e `access-control.spec.ts` | rider-b DELETE: expected 404, received 204 | TM-I-01 |
| Operator-only publish | Policy lets any signed-in user publish | `policy.test.ts`, `publish-notice.test.ts`, `handlers.test.ts`; e2e `access-control.spec.ts` | "a rider token is 403": 3 failed; e2e REST: expected 403, received 202 | TM-E-01 |
| Entry-point inventory | Row for `GET /api/v1/notices/{id}` removed from section 6 | `entry-points.test.ts` | "every route handler … is in the threat model": failed | TM-E-01 |
| REST ignores the cookie | Bearer lookup falls back to the `sda_session` cookie | `handlers.test.ts` | "the session cookie alone does not authorise a write": failed | TM-E-02 |
| Server Action origin check | `experimental.serverActions.allowedOrigins: ['cross-site.example']` | e2e `access-control.spec.ts` | cross-site POST: expected ≥ 400, received 200 | TM-E-02 |
| Outbound allow-list | Host check removed from `checkUpstreamUrl` | `outbound.test.ts` | "refuses a host that is not on the allow-list": 2 failed | TM-S-03 |
| Upstream timeout | The timer no longer aborts | `gateway.test.ts` | "a slow upstream times out": 2 failed (5 s test timeout) | TM-D-01 |
| Token verification | Payload decoded without verifying the signature | `session.test.ts` | "a tampered token is rejected": 3 failed | TM-S-01 |
| Cookie flags | `httpOnly: false` | e2e `auth.spec.ts` | `toMatchObject` on the cookie: `httpOnly` differs | TM-S-01 |
| Uniform sign-in error | Unknown name throws its own error | `session.test.ts`; e2e `auth.spec.ts` | "… an unknown name alike": failed; e2e: "Something went wrong" ≠ "The name or password is wrong." | TM-S-02 |
| Sign-in limit | `take()` always allows | `rate-limiter.test.ts` | "refuses a key past its limit": 2 failed | TM-S-02 |
| Throttled windows kept | Eviction may drop a throttled window | `rate-limiter.test.ts` | "a throttled window is never evicted early": failed | TM-S-02 |
| Bounded limiter evicts | A full table never evicts (refuses everyone) | `rate-limiter.test.ts` | "when full, a new key evicts the oldest window under budget": failed | TM-D-02 |
| Policy fails closed | `catch` returns `true` | `policy.test.ts` | "a rule that throws denies": failed | TM-D-02 |
| Page-size limit | `pageMax` 50 → 5000 | `limits.test.ts`, `handlers.test.ts` | "a page size over 50 is a 400": 2 failed | TM-D-02 |
| Message validation | Unknown-field check and domain-rule failure removed | `handler.test.ts` | "an oversized headline is refused" and 3 more: 4 failed | TM-T-02 |
| Actions pinned | One `uses:` changed to `actions/checkout@v7` | `workflows.test.ts` | "every action is pinned to a full commit hash": failed | TM-T-01 |
| Audit redaction | Redaction pattern matches nothing | `audit-log.test.ts` | "cookie, authorization, password and token values are redacted": failed | TM-R-01 |
| React escaping | Notice headline rendered with `dangerouslySetInnerHTML` | e2e `xss.spec.ts` | the `<img …>` text missing from the heading (rendered as an element) | TM-I-02 |
| Lint ban on raw HTML | (positive check) a file using `dangerouslySetInnerHTML` linted | `eslint` | `error Raw HTML is not allowed (TM-I-02) no-restricted-syntax` | TM-I-02 |
| No secret in the browser | Session secret appended to a client component's prop on the departures page | e2e `secrets.spec.ts` | "SDA_SESSION_SECRET in the HTML of /stops/HSL:1020448/departures" | TM-I-03 |
| Personal responses private | REST `PRIVATE` = `public, max-age=30` | e2e `headers.spec.ts` | REST personal read: expected `private, no-store`, received `public, max-age=30` | TM-I-04 |
| No framework banner | `poweredByHeader: true` | e2e `headers.spec.ts` | `x-powered-by`: received "Next.js" | TM-I-05 |
| Generic errors, tRPC | Formatter passes every message through | `error-format.test.ts` | "an unknown error reaches the client as a generic message": failed | TM-I-05 |
| Generic errors, REST | 500 detail carries the error message | `problem.test.ts` | "an unknown error is a 500 with a generic detail": failed | TM-I-05 |
| Generic errors, Server Actions | Form state carries the error message | `form-state.test.ts` | "an unknown error gives the generic text": failed | TM-I-05 |
| Threat traceability | `TM-S-03` removed from the outbound test titles | `threat-links.test.ts` | "every threat whose response is Mitigate is cited": failed | all |
| Proof paths exist | A proof path in section 8 misspelt | `threat-links.test.ts` | "every proof file named in the register exists": failed | all |
| Load balancer internal (static) | `internal = false` | `terraform test` | `tm_i_06_load_balancer_is_internal_and_fronted_by_cloudfront_only… fail` | TM-I-06 |
| Function role scoped (static) | `dynamodb:*` on `*` | `terraform test` | `tm_e_03_function_roles_are_scoped… fail` (3 assertions) | TM-E-03 |
| Departures never cached (static) | Departures behaviour given the ISR cache policy | `terraform test` | `tm_i_04_cache_behaviours… fail` | TM-I-04 |

In the combined e2e run, two more tests went red only as side effects of the other breaks (the anonymous Server Action case received 200 because the leaked secret made its stop id invalid; the cookie-only REST case because the owner-key break hid rider-a's row); their own mitigations were broken separately above.
