/** In-memory fakes for the use-case tests. Plain TypeScript, so the tests need no package either. */
import type { Actor, FavouriteStop } from '../../domain/actor'
import type { Notice } from '../../domain/notice'
import type { Departure, Route, RouteDetail, Stop, StopDetail } from '../../domain/timetable'
import type { AuditEvent, AuditLog, Clock, FavouriteRepository, IdGenerator, NoticeQueue, NoticeRepository, Page, TimetableGateway } from '../ports'

export const RIDER_A: Actor = { kind: 'user', userId: 'rider-a', role: 'rider' }
export const RIDER_B: Actor = { kind: 'user', userId: 'rider-b', role: 'rider' }
export const OPERATOR: Actor = { kind: 'user', userId: 'operator', role: 'operator' }

const stop = (id: string, name: string): Stop => ({ id, name, code: 'H0001', platformCode: null, lat: 60.17, lon: 24.94, wheelchairBoarding: 'POSSIBLE' })
export const STOP_A = stop('HSL:1020444', 'Stop Alpha')
export const STOP_B = stop('HSL:1020445', 'Stop Beta')
export const ROUTE_4: Route = { id: 'HSL:1004', shortName: '4', longName: 'One end - Other end' }
export const ROUTE_9: Route = { id: 'HSL:1009', shortName: '9', longName: 'North - South' }

export function fakeTimetable(opts: { partial?: boolean } = {}): TimetableGateway & { calls: string[] } {
  const routes: Record<string, RouteDetail> = {
    [ROUTE_4.id]: { ...ROUTE_4, directions: [{ directionId: 0, headsign: 'Other end', stops: [STOP_A, STOP_B] }, { directionId: 1, headsign: 'One end', stops: [STOP_B, STOP_A] }] },
    [ROUTE_9.id]: { ...ROUTE_9, directions: [{ directionId: 0, headsign: 'South', stops: [STOP_A] }] },
  }
  const stops: Record<string, StopDetail> = {
    [STOP_A.id]: { ...STOP_A, routes: [ROUTE_4, ROUTE_9] },
    [STOP_B.id]: { ...STOP_B, routes: [ROUTE_4] },
  }
  const calls: string[] = []
  return {
    calls,
    listRoutes: async () => [ROUTE_4, ROUTE_9],
    getRoute: async (id) => routes[id] ?? null,
    getStop: async (id) => stops[id] ?? null,
    searchStops: async (name, page) => {
      const items = Object.values(stops).filter((s) => s.name.toLowerCase().includes(name.toLowerCase()))
      return { items: items.slice(0, page.first), endCursor: null, hasNextPage: false }
    },
    departures: async (stopId, o) => {
      calls.push(`departures:${stopId}:${o.startTime}:${o.count}`)
      const d: Departure = { routeId: ROUTE_4.id, routeShortName: '4', headsign: 'Other end', serviceDay: 1765749600, scheduledDeparture: 36000, realtimeDeparture: 36180, departureDelay: 180, realtime: true, realtimeState: 'UPDATED' }
      return { departures: [d], partial: opts.partial ?? false }
    },
  }
}

export function fakeFavourites(): FavouriteRepository & { rows: FavouriteStop[] } {
  const rows: FavouriteStop[] = []
  return {
    rows,
    list: async (userId) => rows.filter((r) => r.userId === userId),
    add: async (fav) => {
      const i = rows.findIndex((r) => r.userId === fav.userId && r.stopId === fav.stopId)
      if (i >= 0) rows.splice(i, 1)
      rows.push(fav)
    },
    remove: async (userId, stopId) => {
      const i = rows.findIndex((r) => r.userId === userId && r.stopId === stopId)
      if (i < 0) return false
      rows.splice(i, 1)
      return true
    },
  }
}

export function fakeNotices(notices: Notice[] = []): NoticeRepository {
  return {
    listActive: async (now, filter, page): Promise<Page<Notice>> => {
      const items = notices
        .filter((n) => n.startsAt <= now && now < n.endsAt && (!filter.routeId || n.routeIds.includes(filter.routeId)))
        .sort((a, b) => b.publishedAt - a.publishedAt)
      return { items: items.slice(0, page.first), endCursor: null, hasNextPage: items.length > page.first }
    },
    get: async (id) => notices.find((n) => n.id === id) ?? null,
  }
}

export const fakeQueue = (): NoticeQueue & { sent: Notice[] } => {
  const sent: Notice[] = []
  return { sent, enqueue: async (n) => void sent.push(n) }
}

export const fakeAudit = (): AuditLog & { events: AuditEvent[] } => {
  const events: AuditEvent[] = []
  return { events, record: (e) => void events.push(e) }
}

export const fixedClock = (now = Date.UTC(2026, 11, 15, 8, 0, 0)): Clock => ({ now: () => now })

export const fakeIds = (): IdGenerator => {
  let n = 0
  return { newId: () => `id-${++n}`, idFor: (scope, key) => `${scope}/${key}` }
}

export const notice = (over: Partial<Notice> = {}): Notice => ({
  id: 'n1',
  routeIds: [ROUTE_4.id],
  headline: 'Track work',
  description: '',
  severity: 'WARNING',
  startsAt: Date.UTC(2026, 11, 15, 0),
  endsAt: Date.UTC(2026, 11, 16, 0),
  publishedBy: 'operator',
  publishedAt: Date.UTC(2026, 11, 14, 12),
  ...over,
})
