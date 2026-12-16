import { expect, test } from '@playwright/test'
import { addSessionCookie } from '../support'

const PAGES = ['/', '/routes/HSL:1004', '/stops/HSL:1020448', '/stops/HSL:1020448/departures', '/notices', '/saved', '/operator/notices', '/sign-in', '/accessibility']

test("TM-I-03: the run's session key and revalidation secret are in no page and no client chunk", async ({ page, context, request, baseURL }) => {
  const secrets = { SDA_SESSION_SECRET: process.env.SDA_SESSION_SECRET ?? '', SDA_REVALIDATE_SECRET: process.env.SDA_REVALIDATE_SECRET ?? '' }
  for (const [name, value] of Object.entries(secrets)) expect(value.length, `${name} from .state/e2e.env`).toBeGreaterThanOrEqual(32)

  // Signed in as the operator, so the pages that pass the most data to client components are rendered too.
  await addSessionCookie(context, 'operator', baseURL!)
  const chunks = new Set<string>()
  page.on('response', (r) => {
    const path = new URL(r.url()).pathname
    if (path.startsWith('/_next/static/') && path.endsWith('.js')) chunks.add(path)
  })
  for (const path of PAGES) {
    const res = await page.goto(path)
    const html = (await res?.text()) ?? ''
    for (const m of html.matchAll(/\/_next\/static\/[^"'\s\\]+?\.js/g)) chunks.add(m[0])
    // The HTML carries the server-to-client payload of every client component (props included).
    for (const [name, value] of Object.entries(secrets)) expect(html.includes(value), `${name} in the HTML of ${path}`).toBe(false)
    await page.waitForLoadState('networkidle')
  }

  expect(chunks.size).toBeGreaterThan(3)
  for (const chunk of chunks) {
    const body = await (await request.get(chunk)).text()
    for (const [name, value] of Object.entries(secrets)) expect(body.includes(value), `${name} in ${chunk}`).toBe(false)
  }
})
