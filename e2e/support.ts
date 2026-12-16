import AxeBuilder from '@axe-core/playwright'
import { expect, type BrowserContext, type Locator, type Page } from '@playwright/test'

/** Helpers shared by the end-to-end tests. Everything secret comes from the environment of this run (.state/e2e.env). */

export const SESSION_COOKIE = 'sda_session'
export type DemoUser = 'rider-a' | 'rider-b' | 'operator'

function required(name: string): string {
  const v = process.env[name]
  if (!v) throw new Error(`${name} is not set: run the tests through ./demo.sh up (it writes .state/e2e.env)`)
  return v
}

/** SDA_DEMO_USERS is "name:role:password,…", generated per run by demo.sh. */
export function passwordOf(user: DemoUser): string {
  for (const entry of required('SDA_DEMO_USERS').split(',')) {
    const [name, , password] = entry.split(':')
    if (name === user && password) return password
  }
  throw new Error(`${user} is not in SDA_DEMO_USERS`)
}

/** Bearer tokens fetched once by e2e/global-setup.ts: the sign-in limit (5 a minute per client) is shared by the whole run. */
export function tokenOf(user: DemoUser): string {
  const tokens = JSON.parse(required('SDA_E2E_TOKENS')) as Record<string, string>
  const t = tokens[user]
  if (!t) throw new Error(`no token for ${user}`)
  return t
}

export const bearer = (user: DemoUser) => ({ authorization: `Bearer ${tokenOf(user)}` })
/** The session cookie and the bearer token are the same signed token (src/adapters/session/session.ts). */
export const cookieOf = (user: DemoUser) => ({ cookie: `${SESSION_COOKIE}=${tokenOf(user)}` })

/** Signs a browser context in without the form (saves sign-in budget); the journeys that test the form use signIn(). */
export async function addSessionCookie(context: BrowserContext, user: DemoUser, baseURL: string): Promise<void> {
  await context.addCookies([{ name: SESSION_COOKIE, value: tokenOf(user), url: baseURL, httpOnly: true, secure: true, sameSite: 'Lax' }])
}

/** Visible element only: Cache Components keep earlier pages in the DOM, hidden. */
export const visible = (l: Locator) => l.filter({ visible: true })

/** Zero WCAG 2.1 A and AA violations on the page as it is now (the scan is not proof of conformance). */
export async function expectAccessible(page: Page): Promise<void> {
  // axe runs as a script in the page, so a JavaScript-off context cannot be scanned; the same pages are scanned with JavaScript on.
  let result
  try {
    result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  } catch (e) {
    if (String(e).includes('Frame cannot run scripts')) return
    throw e
  }
  const summary = result.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`)
  expect(summary, `axe violations on ${page.url()}`).toEqual([])
}

const RATE_LIMITED = 'Too many attempts'

/** Signs in through the form. If the run's shared sign-in budget is spent, waits for the window to end once. */
export async function signIn(page: Page, user: DemoUser, password = passwordOf(user)): Promise<void> {
  await page.goto('/sign-in')
  for (let attempt = 0; attempt < 2; attempt++) {
    await visible(page.getByLabel('Name')).fill(user)
    await visible(page.getByLabel('Password')).fill(password)
    await visible(page.getByRole('button', { name: 'Sign in' })).click()
    const outcome = await Promise.race([
      page.waitForURL((u) => u.pathname !== '/sign-in', { timeout: 15_000 }).then(() => 'in' as const),
      visible(page.getByRole('alert'))
        .filter({ hasText: /\S/ })
        .waitFor({ timeout: 15_000 })
        .then(() => 'alert' as const),
    ])
    if (outcome === 'in') return
    const text = (await visible(page.getByRole('alert')).filter({ hasText: /\S/ }).first().textContent()) ?? ''
    if (!text.includes(RATE_LIMITED) || attempt > 0) throw new Error(`sign-in as ${user} failed: ${text}`)
    await page.waitForTimeout(61_000)
    await page.goto('/sign-in')
  }
}

/** The fields of a rendered form, as a browser without JavaScript would post them (Server Action hidden fields included). */
export async function formFields(form: Locator): Promise<[string, string][]> {
  return form.evaluate((el) => [...new FormData(el as HTMLFormElement).entries()].map(([k, v]) => [k, String(v)] as [string, string]))
}

export function multipart(fields: [string, string][]): FormData {
  const fd = new FormData()
  for (const [k, v] of fields) fd.append(k, v)
  return fd
}

/** Polls until check() is true, every 500 ms, for at most `ms`. */
export async function eventually(check: () => Promise<boolean>, ms = 20_000): Promise<boolean> {
  const end = Date.now() + ms
  for (;;) {
    if (await check()) return true
    // One last look after the deadline, so a slow check still gets its final try.
    if (Date.now() >= end) return false
    await new Promise((r) => setTimeout(r, 500))
  }
}

/**
 * Reloads `url` until the heading named `name` is visible. Each try waits for it (the per-request part of a page
 * streams in after the first bytes), so an asynchronous write that lands late is still seen; the whole wait is capped.
 */
export async function headingAppears(page: Page, url: string, name: string, timeout = 40_000): Promise<void> {
  await expect(async () => {
    await page.goto(url)
    await expect(visible(page.getByRole('heading', { name }))).toBeVisible({ timeout: 3_000 })
  }, `"${name}" on ${url} within ${timeout / 1000} s`).toPass({ timeout })
}

export const unique = (prefix: string) => `${prefix} ${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`

/** Headline of a notice a test publishes: labelled as a test, and unique. */
export const testHeadline = (what: string) => unique(`End-to-end test: ${what}`)

/** Test notices end this many minutes after they start, so a run leaves no active notice behind for long. */
export const TEST_NOTICE_MINUTES = 5

/** Start and end, as the REST API takes them, of a test notice that is active now and ends soon. */
export const testNoticeWindow = () => ({
  startsAt: new Date(Date.now() - 60_000).toISOString(),
  endsAt: new Date(Date.now() + TEST_NOTICE_MINUTES * 60_000).toISOString(),
})

/** Sets the operator form's end to TEST_NOTICE_MINUTES after its start (both Helsinki wall-clock "YYYY-MM-DDTHH:MM"). */
export async function endSoon(root: Page | Locator): Promise<void> {
  const start = await visible(root.getByLabel('Starts (Helsinki time)')).inputValue()
  const [y, m, d, h, min] = start.split(/[-T:]/).map(Number) as [number, number, number, number, number]
  // Wall-clock arithmetic in UTC fields, so the machine's time zone does not shift it.
  const end = new Date(Date.UTC(y, m - 1, d, h, min + TEST_NOTICE_MINUTES)).toISOString().slice(0, 16)
  await visible(root.getByLabel('Ends (Helsinki time)')).fill(end)
}
