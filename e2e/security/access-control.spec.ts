import { expect, test, type APIRequestContext, type Browser } from '@playwright/test'
import { bearer, cookieOf, endSoon, eventually, formFields, multipart, testHeadline, testNoticeWindow, unique, addSessionCookie, visible, type DemoUser } from '../support'

/**
 * One table of access cases, each run against the three entry styles: REST (/api/v1), tRPC over HTTP (/api/trpc)
 * and Server Actions. Every call goes straight to the endpoint, skipping the pages that would hide the button.
 *
 * How a Server Action is called directly: a page rendered for a user who may use the form (JavaScript off, so
 * React renders the progressive-enhancement form) gives the form's fields, including the hidden $ACTION_* fields
 * that name the action. Those fields are posted as multipart/form-data to the page's URL, as a browser without
 * JavaScript would, with another user's cookie (or none). A positive control posts the same fields with the
 * right user's cookie, so a refusal cannot come from a malformed request.
 */

const STOP = 'HSL:1010424' // a line-4 stop rider-a saves for these tests; no journey saves it
const ORIGIN = 'http://127.0.0.1:3000'

/** Renders `path` without JavaScript as `user` and returns the fields of the form that has `button`. */
async function capture(browser: Browser, baseURL: string, user: DemoUser, path: string, button: string, prepare?: (form: import('@playwright/test').Locator) => Promise<void>) {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL })
  await addSessionCookie(context, user, baseURL)
  const page = await context.newPage()
  await page.goto(path)
  const form = visible(page.locator('form')).filter({ has: page.getByRole('button', { name: button }) }).first()
  await expect(form).toBeVisible()
  if (prepare) await prepare(form)
  const fields = await formFields(form)
  await context.close()
  return fields
}

const postAction = (request: APIRequestContext, path: string, fields: [string, string][], headers: Record<string, string>) =>
  request.post(path, { multipart: multipart(fields), headers: { origin: ORIGIN, ...headers }, maxRedirects: 0 })

const trpcQuery = (request: APIRequestContext, path: string, headers: Record<string, string> = {}) => request.get(`/api/trpc/${path}`, { headers })
const trpcMutation = (request: APIRequestContext, path: string, input: unknown, headers: Record<string, string> = {}) =>
  request.post(`/api/trpc/${path}`, { data: input, headers: { 'content-type': 'application/json', ...headers } })

async function savedStopIds(request: APIRequestContext, user: DemoUser): Promise<string[]> {
  const res = await request.get('/api/v1/me/favourites', { headers: bearer(user) })
  expect(res.status()).toBe(200)
  return ((await res.json()) as { data: { stopId: string }[] }).data.map((s) => s.stopId)
}

const noticeHeadlines = async (request: APIRequestContext): Promise<string[]> =>
  ((await (await request.get('/api/v1/notices?limit=50')).json()) as { data: { items: { headline: string }[] } }).data.items.map((n) => n.headline)

function noticeBody(headline: string) {
  return { routeIds: ['HSL:1009'], headline, description: '', severity: 'INFO', ...testNoticeWindow() }
}

test.describe('access control on all three entry styles', () => {
  test.beforeAll(async ({ request }) => {
    expect((await request.put(`/api/v1/me/favourites/${STOP}`, { headers: bearer('rider-a') })).status()).toBe(204)
  })
  test.afterAll(async ({ request }) => {
    await request.delete(`/api/v1/me/favourites/${STOP}`, { headers: bearer('rider-a') })
  })

  test('TM-I-01: anonymous callers get 401 or the sign-in redirect, never data', async ({ request, browser, baseURL }) => {
    // REST
    expect((await request.get('/api/v1/me/favourites')).status()).toBe(401)
    expect((await request.put(`/api/v1/me/favourites/${STOP}`)).status()).toBe(401)
    expect((await request.delete(`/api/v1/me/favourites/${STOP}`)).status()).toBe(401)
    // tRPC
    const list = await trpcQuery(request, 'favourites.list')
    expect(list.status()).toBe(401)
    expect(((await list.json()) as { error: { data: { code: string } } }).error.data.code).toBe('UNAUTHORIZED')
    expect((await trpcMutation(request, 'favourites.add', { stopId: STOP })).status()).toBe(401)
    expect((await trpcMutation(request, 'favourites.remove', { stopId: STOP })).status()).toBe(401)
    // Server Action: the save form of a departures page, posted with no cookie
    const fields = await capture(browser, baseURL!, 'rider-a', `/stops/${STOP}/departures`, 'Save this stop')
    const res = await postAction(request, `/stops/${STOP}/departures`, fields, {})
    expect(res.status()).toBe(303)
    expect(res.headers()['location']).toMatch(/^\/sign-in\?next=/)
    // and rider-a's row is untouched by all of it
    expect(await savedStopIds(request, 'rider-a')).toContain(STOP)
  })

  test("TM-I-01: rider-b cannot read or remove rider-a's saved stop (404), and rider-a's row stays", async ({ request, browser, baseURL }) => {
    // REST
    expect((await request.delete(`/api/v1/me/favourites/${STOP}`, { headers: bearer('rider-b') })).status()).toBe(404)
    expect(await savedStopIds(request, 'rider-b')).not.toContain(STOP)
    // tRPC
    const removed = await trpcMutation(request, 'favourites.remove', { stopId: STOP }, cookieOf('rider-b'))
    expect(removed.status()).toBe(404)
    const listB = await trpcQuery(request, 'favourites.list', cookieOf('rider-b'))
    expect(JSON.stringify(await listB.json())).not.toContain(STOP)
    // Server Action: rider-a's own Remove form on /saved, posted with rider-b's cookie
    const fields = await capture(browser, baseURL!, 'rider-a', '/saved', 'Remove Ritarihuone')
    expect(fields).toContainEqual(['stopId', STOP])
    const res = await postAction(request, '/saved', fields, cookieOf('rider-b'))
    expect(res.status()).toBe(303)
    expect(await savedStopIds(request, 'rider-a')).toContain(STOP)
    // Positive control: the same fields with rider-a's cookie do remove it (then it is saved again for the other cases).
    expect((await postAction(request, '/saved', fields, cookieOf('rider-a'))).status()).toBe(303)
    expect(await savedStopIds(request, 'rider-a')).not.toContain(STOP)
    expect((await request.put(`/api/v1/me/favourites/${STOP}`, { headers: bearer('rider-a') })).status()).toBe(204)
  })

  test('TM-E-01: a rider calling the operator-only publish directly gets 403 and nothing is published', async ({ request, browser, baseURL }) => {
    const refused = testHeadline('Rider attempt')
    // REST
    const rest = await request.post('/api/v1/notices', { data: noticeBody(refused), headers: { ...bearer('rider-a'), 'idempotency-key': unique('k').replace(/\W/g, '') } })
    expect(rest.status()).toBe(403)
    // tRPC has no publish procedure at all: the private API cannot publish, whoever calls it.
    const trpc = await trpcMutation(request, 'notices.publish', noticeBody(refused), cookieOf('rider-a'))
    expect(trpc.status()).toBe(404)
    // Server Action: the operator's form, posted with a rider's cookie
    const fill = (headline: string) => async (form: import('@playwright/test').Locator) => {
      await form.getByRole('checkbox', { name: /^Line 9/ }).check()
      await form.getByLabel('Headline').fill(headline)
      await endSoon(form)
    }
    const riderFields = await capture(browser, baseURL!, 'operator', '/operator/notices', 'Publish notice', fill(refused))
    const action = await postAction(request, '/operator/notices', riderFields, cookieOf('rider-a'))
    expect(action.status()).toBe(200)
    const html = await action.text()
    expect(html).toContain('You are not allowed to do this.')
    expect(html).not.toContain('Notice queued')
    // Positive control: an operator's post of the same form is queued and arrives; the rider's never does.
    const allowed = testHeadline('Operator control')
    const control = await postAction(request, '/operator/notices', await capture(browser, baseURL!, 'operator', '/operator/notices', 'Publish notice', fill(allowed)), cookieOf('operator'))
    expect(await control.text()).toContain('Notice queued')
    expect(await eventually(async () => (await noticeHeadlines(request)).includes(allowed))).toBe(true)
    expect(await noticeHeadlines(request)).not.toContain(refused)
  })

  test('TM-E-02: REST writes refuse the session cookie without a bearer token', async ({ request }) => {
    expect((await request.put(`/api/v1/me/favourites/HSL:1203416`, { headers: cookieOf('rider-a') })).status()).toBe(401)
    expect((await request.delete(`/api/v1/me/favourites/${STOP}`, { headers: cookieOf('rider-a') })).status()).toBe(401)
    const notice = await request.post('/api/v1/notices', { data: noticeBody(testHeadline('Cookie only')), headers: { ...cookieOf('operator'), 'idempotency-key': 'cookie-only' } })
    expect(notice.status()).toBe(401)
    expect(await savedStopIds(request, 'rider-a')).toContain(STOP)
  })

  test('TM-E-02: a Server Action POST with a cross-site Origin is refused before the action runs', async ({ request, browser, baseURL }) => {
    const headline = testHeadline('Cross-site attempt')
    const fields = await capture(browser, baseURL!, 'operator', '/operator/notices', 'Publish notice', async (form) => {
      await form.getByRole('checkbox', { name: /^Line 9/ }).check()
      await form.getByLabel('Headline').fill(headline)
      await endSoon(form)
    })
    const res = await postAction(request, '/operator/notices', fields, { ...cookieOf('operator'), origin: 'https://cross-site.example' })
    expect(res.status()).toBeGreaterThanOrEqual(400)
    expect(await res.text()).not.toContain('Notice queued')
    await new Promise((r) => setTimeout(r, 5_000))
    expect(await noticeHeadlines(request)).not.toContain(headline)
  })
})
