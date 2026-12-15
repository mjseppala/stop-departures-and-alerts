import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseGtfsTime } from './time'

/** Feed id that prefixes every id, as in Digitransit ("HSL:1020444"). */
export const FEED = 'HSL'

export interface StopRow {
  gtfsId: string
  name: string
  code: string | null
  desc: string | null
  lat: number
  lon: number
  platformCode: string | null
  wheelchairBoarding: 'POSSIBLE' | 'NOT_POSSIBLE' | 'NO_INFORMATION'
}
export interface RouteRow {
  gtfsId: string
  shortName: string
  longName: string
  mode: 'TRAM' | 'SUBWAY' | 'RAIL' | 'BUS' | 'FERRY'
}
export interface TripRow {
  gtfsId: string
  routeId: string
  headsign: string
  directionId: 0 | 1
}
export interface StopTimeRow {
  tripId: string
  stopId: string
  arrival: number
  departure: number
  sequence: number
}
export interface PatternRow {
  code: string
  routeId: string
  directionId: 0 | 1
  headsign: string
  stopIds: string[]
}

export interface Timetable {
  stops: Map<string, StopRow>
  routes: Map<string, RouteRow>
  trips: Map<string, TripRow>
  stopTimesByStop: Map<string, StopTimeRow[]>
  patterns: PatternRow[]
}

/** RFC 4180 CSV with a header row; GTFS files are small enough to read whole. */
export function parseCsv(text: string): Record<string, string>[] {
  const records: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  const src = text.replace(/^﻿/, '')
  const endRow = () => {
    row.push(field)
    records.push(row)
    row = []
    field = ''
  }
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"'
        i++
      } else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++
      endRow()
    } else field += c
  }
  if (field !== '' || row.length > 0) endRow()
  const [header, ...body] = records
  if (!header) return []
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])))
}

const blankToNull = (s: string | undefined) => (s && s.trim() !== '' ? s.trim() : null)
const WHEELCHAIR = { '1': 'POSSIBLE', '2': 'NOT_POSSIBLE' } as const
const MODES: Record<string, RouteRow['mode']> = { '0': 'TRAM', '1': 'SUBWAY', '2': 'RAIL', '3': 'BUS', '4': 'FERRY' }

export function loadTimetable(dir: string): Timetable {
  const read = (name: string) => parseCsv(readFileSync(join(dir, name), 'utf8'))
  const id = (raw: string) => `${FEED}:${raw}`

  const stops = new Map<string, StopRow>()
  for (const r of read('stops.txt')) {
    const s: StopRow = {
      gtfsId: id(r.stop_id!),
      name: r.stop_name!,
      code: blankToNull(r.stop_code),
      desc: blankToNull(r.stop_desc),
      lat: Number(r.stop_lat),
      lon: Number(r.stop_lon),
      platformCode: blankToNull(r.platform_code),
      wheelchairBoarding: WHEELCHAIR[r.wheelchair_boarding as '1' | '2'] ?? 'NO_INFORMATION',
    }
    stops.set(s.gtfsId, s)
  }
  const routes = new Map<string, RouteRow>()
  for (const r of read('routes.txt')) {
    routes.set(id(r.route_id!), { gtfsId: id(r.route_id!), shortName: r.route_short_name!, longName: r.route_long_name!, mode: MODES[r.route_type!] ?? 'BUS' })
  }
  const trips = new Map<string, TripRow>()
  for (const r of read('trips.txt')) {
    trips.set(id(r.trip_id!), { gtfsId: id(r.trip_id!), routeId: id(r.route_id!), headsign: r.trip_headsign!, directionId: r.direction_id === '1' ? 1 : 0 })
  }
  const stopTimesByStop = new Map<string, StopTimeRow[]>()
  const stopsOfTrip = new Map<string, StopTimeRow[]>()
  for (const r of read('stop_times.txt')) {
    const st: StopTimeRow = { tripId: id(r.trip_id!), stopId: id(r.stop_id!), arrival: parseGtfsTime(r.arrival_time!), departure: parseGtfsTime(r.departure_time!), sequence: Number(r.stop_sequence) }
    for (const [map, key] of [[stopTimesByStop, st.stopId], [stopsOfTrip, st.tripId]] as const) {
      const list = map.get(key) ?? []
      list.push(st)
      map.set(key, list)
    }
  }
  return { stops, routes, trips, stopTimesByStop, patterns: derivePatterns(trips, stopsOfTrip) }
}

/** A pattern is a distinct stop sequence of a route in one direction; the most used come first. */
function derivePatterns(trips: Map<string, TripRow>, stopsOfTrip: Map<string, StopTimeRow[]>): PatternRow[] {
  const groups = new Map<string, { trip: TripRow; stopIds: string[]; count: number }>()
  for (const [tripId, sts] of stopsOfTrip) {
    const trip = trips.get(tripId)
    if (!trip) continue
    const stopIds = [...sts].sort((a, b) => a.sequence - b.sequence).map((s) => s.stopId)
    const key = `${trip.routeId}|${trip.directionId}|${stopIds.join(',')}`
    const g = groups.get(key)
    if (g) g.count++
    else groups.set(key, { trip, stopIds, count: 1 })
  }
  const sorted = [...groups.values()].sort(
    (a, b) => a.trip.routeId.localeCompare(b.trip.routeId) || a.trip.directionId - b.trip.directionId || b.count - a.count,
  )
  const seen = new Map<string, number>()
  return sorted.map(({ trip, stopIds }) => {
    const prefix = `${trip.routeId}:${trip.directionId}`
    const n = (seen.get(prefix) ?? 0) + 1
    seen.set(prefix, n)
    return { code: `${prefix}:${String(n).padStart(2, '0')}`, routeId: trip.routeId, directionId: trip.directionId, headsign: trip.headsign, stopIds }
  })
}
