import { expect, test, type Page } from '@playwright/test'
import { SESSION_COOKIE, signIn, tokenOf, visible } from '../support'

/** Sends the sign-in form and returns the alert text. Waits once for the run's shared sign-in budget if it is spent. */
async function failedSignIn(page: Page, name: string, password: string): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    await page.goto('/sign-in')
    await visible(page.getByLabel('Name')).fill(name)
    await visible(page.getByLabel('Password')).fill(password)
    await visible(page.getByRole('button', { name: 'Sign in' })).click()
    const alert = visible(page.getByRole('alert')).filter({ hasText: /\S/ })
    await expect(alert).toBeVisible()
    const text = (await alert.textContent()) ?? ''
    if (!text.includes('Too many attempts') || attempt > 0) return text
    await page.waitForTimeout(61_000)
  }
}

const me = async (page: Page, cookie?: string) => {
  const res = await page.request.get('/api/trpc/session.me', { headers: cookie ? { cookie: `${SESSION_COOKIE}=${cookie}` } : {} })
  return ((await res.json()) as { result: { data: { signedIn: boolean } } }).result.data.signedIn
}

test('TM-S-01: the session cookie is HttpOnly, Secure and SameSite=Lax, and sign-out clears it', async ({ page, context }) => {
  await signIn(page, 'rider-b')
  const cookie = (await context.cookies()).find((c) => c.name === SESSION_COOKIE)
  expect(cookie).toBeDefined()
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax', path: '/' })
  expect(cookie!.expires).toBeGreaterThan(Date.now() / 1000)

  await visible(page.getByRole('button', { name: 'Sign out' })).click()
  await expect(visible(page.getByRole('link', { name: 'Sign in' })).first()).toBeVisible()
  expect((await context.cookies()).find((c) => c.name === SESSION_COOKIE)).toBeUndefined()
  // The token itself stays valid until it expires: there is no server-side revocation (threat model, section 9).
})

test('TM-S-01: a tampered session cookie is treated as signed out', async ({ page }) => {
  const token = tokenOf('rider-a')
  expect(await me(page, token)).toBe(true)
  const [h, p, s] = token.split('.') as [string, string, string]
  const claims = JSON.parse(Buffer.from(p, 'base64url').toString()) as Record<string, unknown>
  const forged = `${h}.${Buffer.from(JSON.stringify({ ...claims, role: 'operator' })).toString('base64url')}.${s}`
  const flipped = `${h}.${p}.${s.slice(0, -2)}${s.endsWith('AA') ? 'BB' : 'AA'}`
  for (const bad of [forged, flipped, `${h}.${p}.`]) {
    expect(await me(page, bad)).toBe(false)
    const list = await page.request.get('/api/trpc/favourites.list', { headers: { cookie: `${SESSION_COOKIE}=${bad}` } })
    expect(list.status()).toBe(401)
  }
  // The forged operator role is not honoured on the operator page either.
  // (The redirect to sign-in happens inside the streamed part of the page, so it arrives as a meta refresh, not a 307.)
  const op = await page.request.get('/operator/notices', { headers: { cookie: `${SESSION_COOKIE}=${forged}` }, maxRedirects: 0 })
  const html = await op.text()
  expect(html).not.toContain('name="headline"')
  expect(html).toContain('/sign-in?next=%2Foperator%2Fnotices')
})

test('TM-S-02: an unknown name and a wrong password get the same error text', async ({ page }) => {
  const unknown = await failedSignIn(page, 'no-such-user', 'whatever-password')
  const wrong = await failedSignIn(page, 'rider-a', 'not-the-password')
  expect(unknown).toBe('The name or password is wrong.')
  expect(wrong).toBe(unknown)
})
