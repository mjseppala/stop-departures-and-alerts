import { describe, expect, it } from 'vitest'
import type { Departure } from '../../domain/timetable'
import { departureStatus, presentBoard, presentDeparture, presentNotice, presentPage } from './presenters'

const dep = (over: Partial<Departure> = {}): Departure => ({
  routeId: 'HSL:1004',
  routeShortName: '4',
  headsign: 'Katajanokka',
  serviceDay: Date.UTC(2026, 11, 14, 22) / 1000, // local midnight of 15 Dec in Helsinki
  scheduledDeparture: 10 * 3600,
  realtimeDeparture: 10 * 3600 + 180,
  departureDelay: 180,
  realtime: true,
  realtimeState: 'UPDATED',
  ...over,
})

describe('presenters', () => {
  it('says the status in words', () => {
    expect(departureStatus(dep())).toBe('3 min late')
    expect(departureStatus(dep({ departureDelay: 20 }))).toBe('on time')
    expect(departureStatus(dep({ departureDelay: -61 }))).toBe('1 min early')
    expect(departureStatus(dep({ realtimeState: 'CANCELED' }))).toBe('cancelled')
    expect(departureStatus(dep({ realtime: false, realtimeState: 'SCHEDULED' }))).toBe('scheduled')
  })

  it('formats times in Helsinki and counts minutes away', () => {
    const v = presentDeparture(dep(), Date.UTC(2026, 11, 15, 7, 55))
    expect(v).toMatchObject({ time: '10:03', scheduledTime: '10:00', iso: '2026-12-15T08:03:00.000Z', minutesAway: 8 })
  })

  it('names lines of a notice and keeps its text as data', () => {
    const v = presentNotice(
      { id: 'n', routeIds: ['HSL:1004'], headline: '<img src=x onerror=alert(1)>', description: '', severity: 'SEVERE', startsAt: 0, endsAt: 1, publishedBy: 'o', publishedAt: 0 },
      new Map([['HSL:1004', '4']]),
    )
    expect(v.lines).toEqual(['4'])
    expect(v.headline).toBe('<img src=x onerror=alert(1)>')
    expect(v.severityText).toBe('Severe disruption')
  })

  it('gives nextCursor only when there is a next page', () => {
    expect(presentPage({ items: [1], endCursor: 'c', hasNextPage: false }, String).nextCursor).toBeNull()
    expect(presentPage({ items: [1], endCursor: 'c', hasNextPage: true }, String)).toEqual({ items: ['1'], nextCursor: 'c' })
  })

  it('builds a board view with the retrieval time', () => {
    const board = presentBoard({
      stop: { id: 'HSL:1', name: 'A', code: null, platformCode: null, lat: 0, lon: 0, wheelchairBoarding: 'POSSIBLE', routes: [{ id: 'HSL:1009', shortName: '9', longName: '' }, { id: 'HSL:1004', shortName: '4', longName: '' }] },
      departures: [dep()],
      partial: true,
      notices: [],
      retrievedAt: Date.UTC(2026, 11, 15, 8, 0),
    })
    expect(board.stop.lines.map((l) => l.shortName)).toEqual(['4', '9'])
    expect(board).toMatchObject({ partial: true, retrievedAtText: '10:00' })
  })
})
