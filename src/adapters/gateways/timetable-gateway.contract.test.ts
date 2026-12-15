import { describe, expect, it } from 'vitest'
import type { TimetableGateway } from '../../application/ports'
import { DomainError } from '../../domain/errors'
import { departureTime } from '../../domain/timetable'
// Tests may start the upstream in-process; application code imports it only from src/main.
import { createUpstream } from '../../../upstream-timetable/src/upstream'
import { createInMemoryTimetable } from './in-memory-timetable'
import { createTimetableGateway } from './timetable-graphql/gateway'

const START = Date.parse('2026-12-16T08:00:00+02:00') / 1000
const yoga = createUpstream({ now: () => START * 1000 })

const gateways: [string, () => TimetableGateway][] = [
  ['in-memory fake', createInMemoryTimetable],
  ['GraphQL gateway over yoga.fetch', () => createTimetableGateway({ fetch: (url, init) => yoga.fetch(url, init), url: 'http://127.0.0.1:4000/graphql' })],
]

describe.each(gateways)('TimetableGateway contract: %s', (_name, make) => {
  const gw = make()

  it('lists lines 4 and 9', async () => {
    const routes = await gw.listRoutes()
    expect(routes.map((r) => [r.id, r.shortName])).toEqual([
      ['HSL:1004', '4'],
      ['HSL:1009', '9'],
    ])
  })

  it('gets a stop with the routes through it, and null for an unknown one', async () => {
    const stop = await gw.getStop('HSL:1020444')
    expect(stop).toMatchObject({ id: 'HSL:1020444', name: 'Lasipalatsi', code: 'H0101' })
    expect(stop!.routes.map((r) => r.id)).toContain('HSL:1004')
    expect(await gw.getStop('HSL:9999999')).toBeNull()
  })

  it('gets a route with its directions in order, and null for an unknown one', async () => {
    const route = await gw.getRoute('HSL:1004')
    expect(route?.directions.map((d) => d.directionId)).toEqual([0, 1])
    expect(route!.directions[0]!.headsign).toBe('Munkkiniemi')
    expect(route!.directions[0]!.stops.map((s) => s.id)).toContain('HSL:1020444')
    expect(route!.directions[1]!.stops.map((s) => s.id)).toContain('HSL:1020443')
    expect(await gw.getRoute('HSL:9999')).toBeNull()
  })

  it('pages a stop search with an opaque cursor', async () => {
    const first = await gw.searchStops('lasipalatsi', { first: 1 })
    expect(first.items).toHaveLength(1)
    expect(first.hasNextPage).toBe(true)
    const second = await gw.searchStops('lasipalatsi', { first: 1, after: first.endCursor! })
    expect(second.hasNextPage).toBe(false)
    expect([...first.items, ...second.items].map((s) => s.id).sort()).toEqual(['HSL:1020443', 'HSL:1020444'])
  })

  it('refuses a cursor it did not make and a page size out of range', async () => {
    await expect(gw.searchStops('lasi', { first: 1, after: 'not-a-cursor' })).rejects.toBeInstanceOf(DomainError)
    await expect(gw.searchStops('lasi', { first: 0 })).rejects.toBeInstanceOf(DomainError)
  })

  it('gives the next departures in time order from the start time', async () => {
    const { departures, partial } = await gw.departures('HSL:1020444', { startTime: START, count: 5 })
    expect(partial).toBe(false)
    expect(departures).toHaveLength(5)
    const times = departures.map(departureTime)
    expect(times).toEqual([...times].sort((a, b) => a - b))
    expect(times[0]).toBeGreaterThanOrEqual(START)
    expect(departures.every((d) => d.routeId === 'HSL:1004' && d.routeShortName === '4')).toBe(true)
  })

  it('flags the always-failing stop as partial', async () => {
    expect(await gw.departures('HSL:0000000', { startTime: START, count: 5 })).toEqual({ departures: [], partial: true })
  })
})
