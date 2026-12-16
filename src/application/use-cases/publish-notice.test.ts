import { describe, expect, it } from 'vitest'
import { ANONYMOUS } from '../../domain/actor'
import { DomainError } from '../../domain/errors'
import type { NoticeDraft } from '../../domain/notice'
import { ForbiddenError, UnauthenticatedError } from '../errors'
import { publishNotice } from './publish-notice'
import { OPERATOR, RIDER_A, ROUTE_4, fakeAudit, fakeIds, fakeQueue, fakeTimetable, fixedClock } from './test-fakes'

const draft: NoticeDraft = {
  routeIds: [ROUTE_4.id],
  headline: '  Track work at the depot ',
  description: 'Line 4 runs every 10 minutes.',
  severity: 'WARNING',
  startsAt: Date.UTC(2026, 11, 15, 8),
  endsAt: Date.UTC(2026, 11, 15, 18),
}

function setup() {
  const queue = fakeQueue()
  const audit = fakeAudit()
  return { queue, audit, run: publishNotice({ timetable: fakeTimetable(), queue, audit, clock: fixedClock(), ids: fakeIds() }) }
}

describe('publishNotice', () => {
  it('queues the notice with the operator as publisher and records the event', async () => {
    const s = setup()
    const { id } = await s.run(OPERATOR, { draft })
    expect(id).toBe('id-1')
    expect(s.queue.sent).toHaveLength(1)
    expect(s.queue.sent[0]).toMatchObject({ id, headline: 'Track work at the depot', publishedBy: 'operator', publishedAt: fixedClock().now() })
    expect(s.audit.events).toEqual([{ action: 'notice:publish', outcome: 'allowed', actor: 'operator', target: `notice:${id}` }])
  })

  it('TM-E-01: a rider calling the use case directly is refused, nothing is queued, the refusal is audited', async () => {
    const s = setup()
    await expect(s.run(RIDER_A, { draft })).rejects.toBeInstanceOf(ForbiddenError)
    await expect(s.run(ANONYMOUS, { draft })).rejects.toBeInstanceOf(UnauthenticatedError)
    expect(s.queue.sent).toEqual([])
    expect(s.audit.events.map((e) => [e.outcome, e.actor])).toEqual([
      ['denied', 'rider-a'],
      ['denied', 'anonymous'],
    ])
  })

  it('an unknown line or an implausible window is a DomainError naming the field', async () => {
    const s = setup()
    await expect(s.run(OPERATOR, { draft: { ...draft, routeIds: ['HSL:9999'] } })).rejects.toMatchObject({ field: 'routeIds' })
    await expect(s.run(OPERATOR, { draft: { ...draft, endsAt: draft.startsAt } })).rejects.toBeInstanceOf(DomainError)
    expect(s.queue.sent).toEqual([])
  })

  it('the same idempotency key gives the same id, scoped to the operator', async () => {
    const s = setup()
    const a = await s.run(OPERATOR, { draft, idempotencyKey: 'k-1' })
    const b = await s.run(OPERATOR, { draft, idempotencyKey: 'k-1' })
    expect(a.id).toBe(b.id)
    expect(a.id).toBe('notice:operator/k-1')
  })
})
