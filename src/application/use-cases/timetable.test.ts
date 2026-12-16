import { describe, expect, it } from 'vitest'
import { ANONYMOUS } from '../../domain/actor'
import { NotFoundError } from '../errors'
import { getDepartures } from './get-departures'
import { getRoute } from './get-route'
import { getStop } from './get-stop'
import { listActiveNotices } from './list-active-notices'
import { listRoutes } from './list-routes'
import { listTimetableIds } from './list-stop-ids'
import { searchStops } from './search-stops'
import { ROUTE_4, ROUTE_9, STOP_A, STOP_B, fakeNotices, fakeTimetable, fixedClock, notice } from './test-fakes'

describe('timetable reads', () => {
  const timetable = fakeTimetable()

  it('lists routes and finds a route and a stop for anyone', async () => {
    expect((await listRoutes({ timetable })(ANONYMOUS)).map((r) => r.shortName)).toEqual(['4', '9'])
    expect((await getRoute({ timetable })(ANONYMOUS, { id: ROUTE_4.id })).directions).toHaveLength(2)
    expect((await getStop({ timetable })(ANONYMOUS, { id: STOP_A.id })).routes).toHaveLength(2)
  })

  it('an unknown route or stop is NotFound', async () => {
    await expect(getRoute({ timetable })(ANONYMOUS, { id: 'HSL:nope' })).rejects.toBeInstanceOf(NotFoundError)
    await expect(getStop({ timetable })(ANONYMOUS, { id: 'HSL:nope' })).rejects.toBeInstanceOf(NotFoundError)
  })

  it('lists every route id and every stop on them once (never empty)', async () => {
    const ids = await listTimetableIds({ timetable })(ANONYMOUS)
    expect(ids.routeIds).toEqual([ROUTE_4.id, ROUTE_9.id])
    expect(ids.stopIds.sort()).toEqual([STOP_A.id, STOP_B.id])
  })

  it('searches stops by name with a page size', async () => {
    const page = await searchStops({ timetable })(ANONYMOUS, { name: 'beta', first: 5 })
    expect(page.items.map((s) => s.id)).toEqual([STOP_B.id])
  })
})

describe('getDepartures', () => {
  const clock = fixedClock()
  const n4 = notice({ id: 'n4', routeIds: [ROUTE_4.id], publishedAt: 1 })
  const n9 = notice({ id: 'n9', routeIds: [ROUTE_9.id], publishedAt: 2 })
  const both = notice({ id: 'both', routeIds: [ROUTE_4.id, ROUTE_9.id], publishedAt: 3 })
  const expired = notice({ id: 'old', endsAt: clock.now() - 1 })

  it('reads departures from the clock and adds the active notices of the lines through the stop, newest first, once each', async () => {
    const timetable = fakeTimetable()
    const board = await getDepartures({ timetable, notices: fakeNotices([n4, n9, both, expired]), clock })(ANONYMOUS, { stopId: STOP_A.id, count: 10 })
    expect(timetable.calls).toEqual([`departures:${STOP_A.id}:${clock.now() / 1000}:10`])
    expect(board.notices.map((n) => n.id)).toEqual(['both', 'n9', 'n4'])
    expect(board.partial).toBe(false)
    expect(board.retrievedAt).toBe(clock.now())
  })

  it('passes the partial flag through and leaves out notices of other lines', async () => {
    const board = await getDepartures({ timetable: fakeTimetable({ partial: true }), notices: fakeNotices([n9]), clock })(ANONYMOUS, { stopId: STOP_B.id, count: 5 })
    expect(board.partial).toBe(true)
    expect(board.notices).toEqual([])
  })

  it('an unknown stop is NotFound', async () => {
    await expect(getDepartures({ timetable: fakeTimetable(), notices: fakeNotices(), clock })(ANONYMOUS, { stopId: 'HSL:x', count: 5 })).rejects.toBeInstanceOf(NotFoundError)
  })
})

describe('listActiveNotices', () => {
  it('returns only notices active now, filtered by line', async () => {
    const clock = fixedClock()
    const page = await listActiveNotices({ notices: fakeNotices([notice({ id: 'a' }), notice({ id: 'b', routeIds: [ROUTE_9.id] }), notice({ id: 'c', startsAt: clock.now() + 1 })]), clock })(ANONYMOUS, { routeId: ROUTE_9.id, first: 10 })
    expect(page.items.map((n) => n.id)).toEqual(['b'])
  })
})

describe('getNotice', () => {
  it('finds a stored notice and is NotFound before it is written', async () => {
    const { getNotice } = await import('./get-notice')
    const run = getNotice({ notices: fakeNotices([notice({ id: 'n1' })]) })
    expect((await run(ANONYMOUS, { id: 'n1' })).headline).toBe('Track work')
    await expect(run(ANONYMOUS, { id: 'later' })).rejects.toBeInstanceOf(NotFoundError)
  })
})
