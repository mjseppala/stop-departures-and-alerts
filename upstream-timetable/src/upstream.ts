import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createSchema, createYoga } from 'graphql-yoga'
import { departuresAt, type StoptimeOut } from './departures'
import { loadTimetable, type PatternRow, type RouteRow, type StopRow, type Timetable, type TripRow } from './gtfs'

/** Its departures always fail, so callers can test a partial response (a field error beside data). */
export const ERROR_STOP_ID = 'HSL:0000000'

const ERROR_STOP: StopRow = {
  gtfsId: ERROR_STOP_ID,
  name: 'Test stop (departures always fail)',
  code: null,
  desc: null,
  lat: 60.17,
  lon: 24.94,
  platformCode: null,
  wheelchairBoarding: 'NO_INFORMATION',
}

export interface UpstreamOptions {
  /** Unix milliseconds; "now" when a query leaves startTime at 0. */
  now: () => number
  /** Folder holding upstream-timetable/schema.graphql and fixture/hsl-trams/; defaults to the working directory. */
  root?: string
}

interface StoptimesArgs {
  numberOfDepartures: number
  omitCanceled: boolean
  startTime: number
  timeRange: number
}

const matches = (needle: string | null | undefined, ...hay: (string | null)[]) =>
  !needle || hay.some((h) => h !== null && h.toLowerCase().includes(needle.trim().toLowerCase()))

/** Arguments are clamped, not refused. (A GraphQLError thrown here would be masked when two copies of graphql are loaded, as under Vitest.) */
const clamp = (value: unknown, min: number, max: number): number =>
  typeof value === 'number' && Number.isSafeInteger(value) ? Math.min(max, Math.max(min, value)) : min

function resolvers(tt: Timetable, now: () => number) {
  const stopById = (id: string) => (id === ERROR_STOP_ID ? ERROR_STOP : (tt.stops.get(id) ?? null))
  const patternsOfStop = (s: StopRow) => tt.patterns.filter((p) => p.stopIds.includes(s.gtfsId))
  const routesOfStop = (s: StopRow) => [...new Set(patternsOfStop(s).map((p) => p.routeId))].map((id) => tt.routes.get(id)!)
  const byName = (a: StopRow, b: StopRow) => a.name.localeCompare(b.name, 'fi') || a.gtfsId.localeCompare(b.gtfsId)

  return {
    QueryType: {
      stop: (_: unknown, { id }: { id: string }) => stopById(id),
      stops: (_: unknown, { name }: { name?: string | null }) => [...tt.stops.values()].filter((s) => matches(name, s.name, s.code)).sort(byName),
      route: (_: unknown, { id }: { id: string }) => tt.routes.get(id) ?? null,
      routes: (_: unknown, { name, transportModes }: { name?: string | null; transportModes?: (string | null)[] | null }) =>
        [...tt.routes.values()].filter((r) => matches(name, r.shortName, r.longName) && (!transportModes || transportModes.includes(r.mode))),
    },
    Stop: {
      vehicleMode: (s: StopRow) => routesOfStop(s)[0]?.mode ?? null,
      routes: routesOfStop,
      patterns: patternsOfStop,
      stoptimesWithoutPatterns: (s: StopRow, args: StoptimesArgs) => {
        if (s.gtfsId === ERROR_STOP_ID) throw new Error('simulated upstream failure') // masked by Yoga as "Unexpected error."
        const startTime = clamp(args.startTime, 0, 8_640_000_000_000) || Math.floor(now() / 1000)
        return departuresAt(tt, s.gtfsId, {
          startTime,
          timeRange: clamp(args.timeRange, 0, 2 * 86_400),
          numberOfDepartures: clamp(args.numberOfDepartures, 0, 100),
          omitCanceled: args.omitCanceled,
        })
      },
    },
    Route: {
      patterns: (r: RouteRow) => tt.patterns.filter((p) => p.routeId === r.gtfsId),
      stops: (r: RouteRow) => [...new Set(tt.patterns.filter((p) => p.routeId === r.gtfsId).flatMap((p) => p.stopIds))].map((id) => tt.stops.get(id)!),
    },
    Pattern: {
      name: (p: PatternRow) => `${tt.routes.get(p.routeId)?.shortName} to ${p.headsign}`,
      route: (p: PatternRow) => tt.routes.get(p.routeId),
      stops: (p: PatternRow) => p.stopIds.map((id) => tt.stops.get(id)!),
    },
    Trip: {
      tripHeadsign: (t: TripRow) => t.headsign,
      directionId: (t: TripRow) => String(t.directionId),
      route: (t: TripRow) => tt.routes.get(t.routeId),
    },
    Stoptime: {
      trip: (st: StoptimeOut) => tt.trips.get(st.tripId) ?? null,
      stop: (st: StoptimeOut) => stopById(st.stopId),
    },
  }
}

/** The timetable GraphQL service as a Yoga instance: serve it with node:http, or call `yoga.fetch` in-process. */
export function createUpstream({ now, root = process.cwd() }: UpstreamOptions) {
  const base = resolve(root)
  const tt = loadTimetable(join(base, 'fixture', 'hsl-trams'))
  const typeDefs = readFileSync(join(base, 'upstream-timetable', 'schema.graphql'), 'utf8')
  return createYoga({
    schema: createSchema({ typeDefs, resolvers: resolvers(tt, now) }),
    // Every unexpected error becomes "Unexpected error." with no original error attached, whatever NODE_ENV says.
    maskedErrors: { isDev: false },
    logging: 'warn', // errors and warnings only, not a line per request
    graphiql: false,
    landingPage: false,
  })
}
