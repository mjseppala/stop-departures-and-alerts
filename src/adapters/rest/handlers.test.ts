import { describe, expect, it } from 'vitest'
import { STOP_A, STOP_B } from '../../application/use-cases/test-fakes'
import { createSessionCodec } from '../session/session'
import { testApp } from '../test-app'
import * as h from './handlers'
import type { RestDeps } from './handlers'

const session = createSessionCodec('ab'.repeat(32))
const SECRET = 'cd'.repeat(32)

function deps(app = testApp()): RestDeps & { revalidated: number } {
  const d = {
    useCases: app.useCases,
    session,
    revalidateSecret: SECRET,
    revalidated: 0,
    revalidateTimetable: () => void d.revalidated++,
    clientKey: '127.0.0.1',
    requestId: 'req-1',
    log: () => undefined,
    now: () => Date.UTC(2026, 11, 15, 8),
  }
  return d
}

const url = (path: string) => `http://127.0.0.1:3000${path}`
const tokenFor = (userId: string, role: 'rider' | 'operator') => session.sign({ userId, role })
const bearer = async (userId: string, role: 'rider' | 'operator' = 'rider') => ({ authorization: `Bearer ${await tokenFor(userId, role)}` })
const noticeBody = { routeIds: ['HSL:1004'], headline: 'Track work', severity: 'WARNING', startsAt: '2026-12-15T10:00:00+02:00', endsAt: '2026-12-15T20:00:00+02:00' }
const postNotice = async (d: RestDeps, headers: Record<string, string>, body: unknown = noticeBody) =>
  h.publishNotice(d, new Request(url('/api/v1/notices'), { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }), {})

describe('REST reads', () => {
  it('timetable reads are public for 30 s and carry the data credit and retrieval time', async () => {
    const res = await h.searchStops(deps(), new Request(url('/api/v1/stops?name=stop&limit=5')), {})
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('public, max-age=30')
    const body = await res.json()
    expect(body.data.items).toHaveLength(2)
    expect(body.meta.attribution).toMatch(/^Timetable data: © HSL 2026/)
    expect(body.meta.retrievedAt).toBe('2026-12-15T08:00:00.000Z')
    const board = await h.getDepartures(deps(), new Request(url('/x')), { id: STOP_A.id })
    expect((await board.json()).data.departures[0].status).toBe('3 min late')
  })

  it('TM-D-02: a page size over 50 is a 400 problem with the field named', async () => {
    const res = await h.searchStops(deps(), new Request(url('/api/v1/stops?name=stop&limit=51')), {})
    expect(res.status).toBe(400)
    expect(res.headers.get('content-type')).toBe('application/problem+json')
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(Object.keys((await res.json()).errors)).toEqual(['limit'])
  })

  it('an unknown stop is 404, a malformed id 400', async () => {
    expect((await h.getStop(deps(), new Request(url('/x')), { id: 'HSL:999' })).status).toBe(404)
    expect((await h.getStop(deps(), new Request(url('/x')), { id: 'not an id' })).status).toBe(400)
  })
})

describe('POST /api/v1/notices', () => {
  it('202 with Location; a replay with the same key returns the same id', async () => {
    const d = deps()
    const headers = { ...(await bearer('operator', 'operator')), 'idempotency-key': 'abc-1' }
    const first = await postNotice(d, headers)
    const again = await postNotice(d, headers)
    expect(first.status).toBe(202)
    const { id } = await first.json()
    expect(first.headers.get('location')).toBe(`/api/v1/notices/${encodeURIComponent(id)}`)
    expect((await again.json()).id).toBe(id)
    expect(first.headers.get('cache-control')).toBe('private, no-store')
  })

  it('requires a well-formed Idempotency-Key', async () => {
    const auth = await bearer('operator', 'operator')
    expect((await postNotice(deps(), auth)).status).toBe(400)
    expect((await postNotice(deps(), { ...auth, 'idempotency-key': 'has space' })).status).toBe(400)
  })

  it('TM-E-01: a rider token is 403 and nothing is queued', async () => {
    const app = testApp()
    const res = await postNotice(deps(app), { ...(await bearer('rider-a')), 'idempotency-key': 'k' })
    expect(res.status).toBe(403)
    expect(app.queue.sent).toEqual([])
  })

  it('TM-E-02: the session cookie alone does not authorise a write', async () => {
    const app = testApp()
    const cookie = `sda_session=${await tokenFor('operator', 'operator')}`
    const res = await postNotice(deps(app), { cookie, 'idempotency-key': 'k' })
    expect(res.status).toBe(401)
    expect(app.queue.sent).toEqual([])
  })

  it('TM-D-02: a body over 16 KB is refused with 413, a non-JSON body with 415', async () => {
    const auth = { ...(await bearer('operator', 'operator')), 'idempotency-key': 'k' }
    expect((await postNotice(deps(), auth, { ...noticeBody, description: 'x'.repeat(17 * 1024) })).status).toBe(413)
    const res = await h.publishNotice(deps(), new Request(url('/api/v1/notices'), { method: 'POST', headers: { ...auth, 'content-type': 'text/plain' }, body: 'x' }), {})
    expect(res.status).toBe(415)
  })

  it('a notice for an unknown line is 422', async () => {
    const res = await postNotice(deps(), { ...(await bearer('operator', 'operator')), 'idempotency-key': 'k' }, { ...noticeBody, routeIds: ['HSL:9999'] })
    expect(res.status).toBe(422)
  })
})

describe('tokens and favourites', () => {
  const tokenReq = (username: string, password: string) =>
    new Request(url('/api/v1/tokens'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password }) })

  it('TM-S-02: a token for the right password; one uniform 401 otherwise; 429 when limited', async () => {
    const ok = await h.createToken(deps(), tokenReq('rider-a', 'pw-rider-a'), {})
    expect(ok.status).toBe(200)
    expect(ok.headers.get('cache-control')).toBe('no-store')
    const token = (await ok.json()).token
    expect(await session.verify(token)).toMatchObject({ userId: 'rider-a' })
    const wrong = await h.createToken(deps(), tokenReq('rider-a', 'nope'), {})
    const unknown = await h.createToken(deps(), tokenReq('nobody', 'nope'), {})
    expect([wrong.status, unknown.status]).toEqual([401, 401])
    expect(await wrong.text()).toBe(await unknown.text())
    const limited = deps(testApp({ signInLimit: 0 }))
    expect((await h.createToken(limited, tokenReq('rider-a', 'pw-rider-a'), {})).status).toBe(429)
  })

  it("TM-I-01: another user's or an absent favourite is 404; lists are private", async () => {
    const d = deps()
    const a = await bearer('rider-a')
    const b = await bearer('rider-b')
    const req = (method: string, headers: Record<string, string>) => new Request(url('/x'), { method, headers })
    expect((await h.putFavourite(d, req('PUT', a), { stopId: STOP_A.id })).status).toBe(204)
    expect((await h.deleteFavourite(d, req('DELETE', b), { stopId: STOP_A.id })).status).toBe(404)
    expect((await h.deleteFavourite(d, req('DELETE', a), { stopId: STOP_B.id })).status).toBe(404)
    const listB = await h.listFavourites(d, req('GET', b), {})
    expect(listB.headers.get('cache-control')).toBe('private, no-store')
    expect((await listB.json()).data).toEqual([])
    expect((await (await h.listFavourites(d, req('GET', a), {})).json()).data.map((f: { stopId: string }) => f.stopId)).toEqual([STOP_A.id])
    expect((await h.listFavourites(d, req('GET', {}), {})).status).toBe(401)
  })
})

describe('POST /api/v1/revalidate', () => {
  it('revalidates only with the shared secret', async () => {
    const d = deps()
    const call = (auth?: string) => h.revalidate(d, new Request(url('/api/v1/revalidate'), { method: 'POST', headers: auth ? { authorization: auth } : {} }), {})
    expect((await call()).status).toBe(401)
    expect((await call(`Bearer ${'0'.repeat(64)}`)).status).toBe(401)
    expect(d.revalidated).toBe(0)
    const ok = await call(`Bearer ${SECRET}`)
    expect(ok.status).toBe(200)
    expect(ok.headers.get('cache-control')).toBe('no-store')
    expect(d.revalidated).toBe(1)
  })
})
