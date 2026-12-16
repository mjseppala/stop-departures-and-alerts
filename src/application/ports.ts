import type { Departure, Route, RouteDetail, RouteId, Stop, StopDetail, StopId } from '../domain/timetable'
import type { FavouriteStop, Role } from '../domain/actor'
import type { Notice } from '../domain/notice'

export interface PageRequest {
  readonly first: number
  readonly after?: string
}

export interface Page<T> {
  readonly items: readonly T[]
  readonly endCursor: string | null
  readonly hasNextPage: boolean
}

/** The upstream timetable service (GraphQL). `partial` is true when the upstream answered with errors and some data. */
export interface TimetableGateway {
  listRoutes(): Promise<readonly Route[]>
  getRoute(id: RouteId): Promise<RouteDetail | null>
  getStop(id: StopId): Promise<StopDetail | null>
  searchStops(name: string, page: PageRequest): Promise<Page<Stop>>
  /** startTime is Unix seconds (like Departure.serviceDay); Clock.now() is milliseconds, so divide by 1000. */
  departures(stopId: StopId, opts: { startTime: number; count: number }): Promise<{ departures: readonly Departure[]; partial: boolean }>
}

export interface FavouriteRepository {
  list(userId: string): Promise<readonly FavouriteStop[]>
  add(fav: FavouriteStop): Promise<void>
  /** Removes only the caller's own row; returns false when there was none. */
  remove(userId: string, stopId: StopId): Promise<boolean>
}

export interface NoticeRepository {
  /** Notices whose window contains `now`, newest first. */
  listActive(now: number, filter: { routeId?: RouteId }, page: PageRequest): Promise<Page<Notice>>
  get(id: string): Promise<Notice | null>
}

/** The command a use case hands to the asynchronous path (queue → function → table). */
export interface NoticeQueue {
  enqueue(notice: Notice): Promise<void>
}

export interface CredentialVerifier {
  /** Constant-time check; returns null for unknown user and wrong password alike. */
  verify(username: string, password: string): Promise<{ userId: string; role: Role } | null>
}

export interface RateLimiter {
  /** Returns false when `key` has used its budget. */
  take(key: string): boolean
}

export type AuditOutcome = 'allowed' | 'denied' | 'failed'

export interface AuditEvent {
  readonly action: string
  readonly outcome: AuditOutcome
  readonly actor: string
  readonly target?: string
}

export interface AuditLog {
  record(event: AuditEvent): void
}

export interface Clock {
  /** Unix milliseconds. */
  now(): number
}

export interface IdGenerator {
  newId(): string
  /** Stable id for an idempotency key: the same (scope, key) always gives the same id. */
  idFor(scope: string, key: string): string
}
