import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { LIMITS } from './limits'
import { IdempotencyKey, NoticeDraftBody, NoticeForm, NoticesQuery, SearchStopsInput, SignInInput, StopId, safeNextPath } from './schemas'
import { epochToHelsinkiLocal, helsinkiLocalToEpoch } from './time'

const body = { routeIds: ['HSL:1004'], headline: 'Track work', description: '', severity: 'WARNING', startsAt: '2026-12-15T08:00:00+02:00', endsAt: '2026-12-15T18:00:00+02:00' }

describe('contract limits', () => {
  it(`TM-D-02: page size is capped at ${LIMITS.pageMax} and defaults when absent`, () => {
    expect(SearchStopsInput.safeParse({ name: 'ka', limit: '51' }).success).toBe(false)
    expect(SearchStopsInput.safeParse({ name: 'ka', limit: '0' }).success).toBe(false)
    expect(SearchStopsInput.parse({ name: 'ka', limit: '50' }).limit).toBe(50)
    expect(NoticesQuery.parse({}).limit).toBe(LIMITS.pageDefault)
    expect(NoticesQuery.safeParse({ limit: '100000' }).success).toBe(false)
  })

  it('TM-D-02: texts, lists, cursors and keys are bounded', () => {
    expect(SearchStopsInput.safeParse({ name: 'x'.repeat(61) }).success).toBe(false)
    expect(SearchStopsInput.safeParse({ name: 'ka', cursor: 'c'.repeat(513) }).success).toBe(false)
    expect(NoticeDraftBody.safeParse({ ...body, headline: 'h'.repeat(121) }).success).toBe(false)
    expect(NoticeDraftBody.safeParse({ ...body, description: 'd'.repeat(1001) }).success).toBe(false)
    expect(NoticeDraftBody.safeParse({ ...body, routeIds: Array.from({ length: 11 }, (_, i) => `HSL:${i}`) }).success).toBe(false)
    expect(SignInInput.safeParse({ username: 'u', password: 'p'.repeat(201) }).success).toBe(false)
    expect(IdempotencyKey.safeParse('k'.repeat(101)).success).toBe(false)
    expect(IdempotencyKey.safeParse('ok_key-1').success).toBe(true)
    expect(IdempotencyKey.safeParse('bad key').success).toBe(false)
  })

  it('TM-D-02: unknown fields are refused, not ignored', () => {
    expect(NoticeDraftBody.safeParse({ ...body, publishedBy: 'someone' }).success).toBe(false)
    expect(SearchStopsInput.safeParse({ name: 'ka', userId: 'x' }).success).toBe(false)
  })

  it('accepts a valid notice body and refuses a time without offset', () => {
    expect(NoticeDraftBody.safeParse(body).success).toBe(true)
    expect(NoticeDraftBody.safeParse({ ...body, startsAt: '2026-12-15T08:00:00' }).success).toBe(false)
  })

  it('ids must look like feed-scoped ids', () => {
    expect(StopId.safeParse('HSL:1020444').success).toBe(true)
    expect(StopId.safeParse('../etc/passwd').success).toBe(false)
    expect(StopId.safeParse('HSL:1 OR 1=1').success).toBe(false)
  })
})

describe('operator form', () => {
  it('reads datetime-local as Helsinki time (UTC+2 in December, UTC+3 in summer)', () => {
    expect(helsinkiLocalToEpoch('2026-12-15T10:30')).toBe(Date.UTC(2026, 11, 15, 8, 30))
    expect(helsinkiLocalToEpoch('2026-07-01T12:00')).toBe(Date.UTC(2026, 6, 1, 9, 0))
    expect(helsinkiLocalToEpoch('2026-03-29T03:30')).toBeNull() // skipped by the spring change
    expect(epochToHelsinkiLocal(Date.UTC(2026, 11, 15, 8, 30))).toBe('2026-12-15T10:30')
  })

  it('gives field errors for an empty form', () => {
    const r = NoticeForm.safeParse({ routeIds: [], headline: ' ', description: '', severity: 'INFO', startsAt: '', endsAt: '' })
    expect(r.success).toBe(false)
    const fields = Object.keys(z.flattenError(r.error!).fieldErrors)
    expect(fields.sort()).toEqual(['endsAt', 'headline', 'routeIds', 'startsAt'])
  })
})

describe('safeNextPath', () => {
  it('keeps a relative path on this site and refuses everything else', () => {
    expect(safeNextPath('/stops/HSL:1020444/departures')).toBe('/stops/HSL:1020444/departures')
    expect(safeNextPath('/saved?x=1')).toBe('/saved?x=1')
    for (const bad of ['//evil.example', '/\\evil.example', 'https://evil.example', 'javascript:alert(1)', '', null, '/a b'])
      expect(safeNextPath(bad)).toBe('/')
  })
})
