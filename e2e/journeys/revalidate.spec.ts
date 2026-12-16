import { expect, test, type APIRequestContext } from '@playwright/test'
import { eventually } from '../support'

const STOP_PAGE = '/stops/HSL:1020448' // a prerendered stop page (generateStaticParams)

/** "Tue 15 Dec, 17:47" from the page, as minutes since midnight (Helsinki wall clock). */
async function generatedAt(request: APIRequestContext): Promise<{ cache: string | undefined; minutes: number; text: string }> {
  const res = await request.get(STOP_PAGE)
  expect(res.status()).toBe(200)
  const text = (await res.text()).match(/Timetable generated at (?:<!-- -->)?([^<]+?)(?:<!-- -->)?\./)?.[1] ?? ''
  const [, hh, mm] = text.match(/(\d{2}):(\d{2})$/) ?? []
  expect(hh, `generation time on ${STOP_PAGE}: "${text}"`).toBeDefined()
  return { cache: res.headers()['x-nextjs-cache'], minutes: Number(hh) * 60 + Number(mm), text }
}

const helsinkiMinutes = () => {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Helsinki', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':')
  return Number(h) * 60 + Number(m)
}

test('ISR: HIT, revalidate refuses a wrong secret (401), accepts the right one (200), then STALE, then HIT with a newer page', async ({ request }) => {
  await request.get(STOP_PAGE) // warm: the first request after a revalidation by another test may regenerate
  const before = await generatedAt(request)
  expect(before.cache).toBe('HIT')

  // The page shows minutes: start a new minute so the regenerated page can be told apart.
  if (helsinkiMinutes() === before.minutes) await new Promise((r) => setTimeout(r, (61 - new Date().getSeconds()) * 1000))

  const wrong = await request.post('/api/v1/revalidate', { headers: { authorization: 'Bearer not-the-secret-of-this-run-0000000000' } })
  expect(wrong.status()).toBe(401)
  expect((await request.post('/api/v1/revalidate')).status()).toBe(401)
  expect((await generatedAt(request)).cache).toBe('HIT')

  const right = await request.post('/api/v1/revalidate', { headers: { authorization: `Bearer ${process.env.SDA_REVALIDATE_SECRET}` } })
  expect(right.status()).toBe(200)
  expect(await right.json()).toEqual({ revalidated: true, tag: 'timetable' })

  const next = await generatedAt(request)
  expect(next.cache === 'STALE' || next.text !== before.text, `after revalidation: ${next.cache}, "${next.text}"`).toBe(true)

  let after = next
  expect(
    await eventually(async () => {
      after = await generatedAt(request)
      return after.cache === 'HIT' && after.text !== before.text
    }, 15_000),
    `a fresh HIT after revalidation (last: ${after.cache}, "${after.text}", before "${before.text}")`,
  ).toBe(true)
  expect((after.minutes - before.minutes + 1440) % 1440).toBeGreaterThan(0)
})
