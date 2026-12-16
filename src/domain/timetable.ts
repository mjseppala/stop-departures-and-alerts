/** Timetable entities. Names follow the upstream GraphQL schema (a subset of Digitransit's) where they overlap. */

/** Feed-scoped GTFS id, for example "HSL:1020444" (stop) or "HSL:1004" (route). */
export type StopId = string
export type RouteId = string

export type WheelchairBoarding = 'POSSIBLE' | 'NOT_POSSIBLE' | 'NO_INFORMATION'
export type RealtimeState = 'SCHEDULED' | 'UPDATED' | 'CANCELED' | 'ADDED' | 'MODIFIED'

export interface Stop {
  readonly id: StopId
  readonly name: string
  readonly code: string | null
  readonly platformCode: string | null
  readonly lat: number
  readonly lon: number
  readonly wheelchairBoarding: WheelchairBoarding
}

export interface Route {
  readonly id: RouteId
  readonly shortName: string
  readonly longName: string
}

/** One direction of a route with its stops in order (a GTFS pattern). */
export interface RouteDirection {
  readonly directionId: 0 | 1
  readonly headsign: string
  readonly stops: readonly Stop[]
}

export interface RouteDetail extends Route {
  readonly directions: readonly RouteDirection[]
}

export interface StopDetail extends Stop {
  readonly routes: readonly Route[]
}

/**
 * A departure as GTFS and Digitransit express it: serviceDay is the Unix time (seconds) of local
 * midnight of the service date; the other times are seconds since that midnight and may exceed 24 h.
 */
export interface Departure {
  readonly routeId: RouteId
  readonly routeShortName: string
  readonly headsign: string
  readonly serviceDay: number
  readonly scheduledDeparture: number
  readonly realtimeDeparture: number
  readonly departureDelay: number
  readonly realtime: boolean
  readonly realtimeState: RealtimeState
}

/** Unix seconds at which the vehicle leaves: serviceDay + realtimeDeparture. */
export const departureTime = (d: Departure): number => d.serviceDay + d.realtimeDeparture
export const scheduledTime = (d: Departure): number => d.serviceDay + d.scheduledDeparture
export const isCancelled = (d: Departure): boolean => d.realtimeState === 'CANCELED'
/** Whole minutes late (negative when early), rounded toward zero. */
export const delayMinutes = (d: Departure): number => Math.trunc(d.departureDelay / 60)
