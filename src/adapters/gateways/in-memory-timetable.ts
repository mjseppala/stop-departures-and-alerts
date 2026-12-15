import type { Page, PageRequest, TimetableGateway } from '../../application/ports'
import { DomainError } from '../../domain/errors'
import type { Departure, Route, RouteDirection, Stop, StopId } from '../../domain/timetable'

/**
 * A TimetableGateway in memory, for use-case tests: five real platforms of lines 4 and 9 and a departure
 * every ten minutes. It passes the same contract suite as the GraphQL gateway (timetable-gateway.contract.test.ts).
 */
export const FAILING_STOP_ID = 'HSL:0000000'

const stop = (id: string, name: string, code: string, platformCode: string | null, lat: number, lon: number): Stop => ({
  id,
  name,
  code,
  platformCode,
  lat,
  lon,
  wheelchairBoarding: 'POSSIBLE',
})

const STOPS: readonly Stop[] = [
  stop('HSL:1020443', 'Lasipalatsi', 'H0102', '52', 60.170231, 24.937846),
  stop('HSL:1020444', 'Lasipalatsi', 'H0101', '51', 60.170461, 24.937728),
  stop('HSL:1020453', 'Päärautatieasema', 'H0301', '41', 60.170347, 24.941008),
  stop('HSL:1020455', 'Senaatintori', 'H0406', null, 60.169047, 24.94991),
  stop('HSL:1111428', 'Hakaniemi', 'H0251', '13', 60.179203, 24.95024),
]

const ROUTES: readonly Route[] = [
  { id: 'HSL:1004', shortName: '4', longName: 'Katajanokka - Lasipalatsi - Meilahti - Munkkiniemi' },
  { id: 'HSL:1009', shortName: '9', longName: 'Länsisatama - Päärautatieas. - Kallio - Pasila as. - Ilmala' },
]

const byId = (ids: string[]) => ids.map((id) => STOPS.find((s) => s.id === id)!)
const DIRECTIONS: Record<string, readonly RouteDirection[]> = {
  'HSL:1004': [
    { directionId: 0, headsign: 'Munkkiniemi', stops: byId(['HSL:1020455', 'HSL:1020444']) },
    { directionId: 1, headsign: 'Katajanokka', stops: byId(['HSL:1020443']) },
  ],
  'HSL:1009': [{ directionId: 0, headsign: 'Ilmala', stops: byId(['HSL:1020453', 'HSL:1111428']) }],
}

const routesOf = (stopId: StopId) => ROUTES.filter((r) => DIRECTIONS[r.id]!.some((d) => d.stops.some((s) => s.id === stopId)))

export function createInMemoryTimetable(): TimetableGateway {
  return {
    async listRoutes() {
      return ROUTES
    },
    async getRoute(id) {
      const route = ROUTES.find((r) => r.id === id)
      return route ? { ...route, directions: DIRECTIONS[id]! } : null
    },
    async getStop(id) {
      const s = STOPS.find((x) => x.id === id)
      return s ? { ...s, routes: routesOf(id) } : null
    },
    async searchStops(name: string, page: PageRequest): Promise<Page<Stop>> {
      if (!Number.isInteger(page.first) || page.first < 1 || page.first > 50) throw new DomainError('INVALID_INPUT', 'first')
      const offset = page.after === undefined ? 0 : Number(/^\d+$/.exec(page.after)?.[0] ?? NaN)
      if (Number.isNaN(offset)) throw new DomainError('INVALID_INPUT', 'after')
      const all = STOPS.filter((s) => s.name.toLowerCase().includes(name.trim().toLowerCase()))
      const items = all.slice(offset, offset + page.first)
      return { items, endCursor: items.length > 0 ? String(offset + items.length) : null, hasNextPage: offset + items.length < all.length }
    },
    async departures(stopId, { startTime, count }) {
      if (stopId === FAILING_STOP_ID) return { departures: [], partial: true }
      const route = routesOf(stopId)[0]
      if (!route) return { departures: [], partial: false }
      const direction = DIRECTIONS[route.id]!.find((d) => d.stops.some((s) => s.id === stopId))!
      const serviceDay = startTime - (startTime % 86_400)
      const first = Math.ceil(startTime / 600) * 600
      const departures: Departure[] = Array.from({ length: count }, (_, i) => ({
        routeId: route.id,
        routeShortName: route.shortName,
        headsign: direction.headsign,
        serviceDay,
        scheduledDeparture: first + i * 600 - serviceDay,
        realtimeDeparture: first + i * 600 - serviceDay,
        departureDelay: 0,
        realtime: true,
        realtimeState: 'UPDATED',
      }))
      return { departures, partial: false }
    },
  }
}
