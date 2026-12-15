import { expect, test } from '@playwright/test'
import { bearer, cookieOf } from '../support'

// The one static policy of next.config.ts. 'unsafe-inline' scripts: see docs/security/threat-model.md, section 9.
const CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'"

const SECURITY_HEADERS = {
  'content-security-policy': CSP,
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'x-frame-options': 'DENY',
  'strict-transport-security': 'max-age=63072000; includeSubDomains',
}

const PER_REQUEST_PAGE = 'private, no-cache, no-store, max-age=0, must-revalidate'

// Route type → path, who asks, and the exact Cache-Control the CloudFront behaviours in infra/modules/edge rely on.
const ROUTES: { type: string; path: string; headers?: () => Record<string, string>; cacheControl: string }[] = [
  { type: 'prerendered page (ISR)', path: '/stops/HSL:1020448', cacheControl: 's-maxage=3600, stale-while-revalidate=82800' },
  { type: 'per-request page', path: '/stops/HSL:1020448/departures', cacheControl: PER_REQUEST_PAGE },
  { type: 'personal page, signed in', path: '/saved', headers: () => cookieOf('rider-a'), cacheControl: PER_REQUEST_PAGE },
  { type: 'REST timetable read', path: '/api/v1/stops/HSL:1020448', cacheControl: 'public, max-age=30' },
  { type: 'REST personal read', path: '/api/v1/me/favourites', headers: () => bearer('rider-a'), cacheControl: 'private, no-store' },
  { type: 'tRPC personal read', path: '/api/trpc/favourites.list', headers: () => cookieOf('rider-a'), cacheControl: 'private, no-store' },
  { type: 'health', path: '/api/health', cacheControl: 'no-store' },
]

for (const r of ROUTES) {
  test(`TM-I-04: ${r.type} (${r.path}) has its exact Cache-Control, the security headers and no X-Powered-By`, async ({ request }) => {
    const res = await request.get(r.path, { headers: r.headers?.() ?? {} })
    expect(res.status()).toBe(200)
    const h = res.headers()
    expect(h['cache-control']).toBe(r.cacheControl)
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(h[name], name).toBe(value)
    expect(h['x-powered-by']).toBeUndefined()
  })
}

test('TM-I-05: a forced error gives a generic body, no message or stack', async ({ request }) => {
  // A page whose URL cannot be decoded fails inside the framework.
  const page = await request.get('/stops/%E0%A4%A')
  expect(page.status()).toBe(500)
  const body = await page.text()
  expect(body).toBe('Internal Server Error')
  expect(page.headers()['x-powered-by']).toBeUndefined()

  // tRPC: an unexpected error (a query sent as POST) gets the generic message from the error formatter.
  const trpc = await request.post('/api/trpc/session.me', { data: {}, headers: { 'content-type': 'application/json' } })
  expect(trpc.status()).toBe(405)
  const json = (await trpc.json()) as { error: { message: string; data: Record<string, unknown> } }
  expect(json.error.message).toBe('Something went wrong. Please try again.')
  expect(json.error.data.stack).toBeUndefined()
  expect(JSON.stringify(json)).not.toMatch(/Unsupported|procedure|node_modules/)
})
