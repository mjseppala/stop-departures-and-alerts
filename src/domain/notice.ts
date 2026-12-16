import type { RouteId } from './timetable'
import { DomainError } from './errors'

export type NoticeSeverity = 'INFO' | 'WARNING' | 'SEVERE'
export const NOTICE_SEVERITIES: readonly NoticeSeverity[] = ['INFO', 'WARNING', 'SEVERE']

/** A disruption notice published by an operator. Times are Unix milliseconds. */
export interface Notice {
  readonly id: string
  readonly routeIds: readonly RouteId[]
  readonly headline: string
  readonly description: string
  readonly severity: NoticeSeverity
  readonly startsAt: number
  readonly endsAt: number
  readonly publishedBy: string
  readonly publishedAt: number
}

export interface NoticeDraft {
  readonly routeIds: readonly RouteId[]
  readonly headline: string
  readonly description: string
  readonly severity: NoticeSeverity
  readonly startsAt: number
  readonly endsAt: number
}

export const NOTICE_LIMITS = {
  headlineMax: 120,
  descriptionMax: 1000,
  maxDurationMs: 7 * 24 * 60 * 60 * 1000,
  routesMax: 10,
} as const

/** Plausibility rules (TM-T-02): a notice is short, names known lines and ends within a week of starting. */
export function checkNoticeDraft(draft: NoticeDraft, knownRoutes: ReadonlySet<RouteId>): void {
  const headline = draft.headline.trim()
  if (headline.length === 0 || headline.length > NOTICE_LIMITS.headlineMax) throw new DomainError('INVALID_NOTICE', 'headline')
  if (draft.description.length > NOTICE_LIMITS.descriptionMax) throw new DomainError('INVALID_NOTICE', 'description')
  if (draft.routeIds.length === 0 || draft.routeIds.length > NOTICE_LIMITS.routesMax) throw new DomainError('INVALID_NOTICE', 'routeIds')
  if (draft.routeIds.some((r) => !knownRoutes.has(r))) throw new DomainError('INVALID_NOTICE', 'routeIds')
  if (!(draft.endsAt > draft.startsAt)) throw new DomainError('INVALID_NOTICE', 'endsAt')
  if (draft.endsAt - draft.startsAt > NOTICE_LIMITS.maxDurationMs) throw new DomainError('INVALID_NOTICE', 'endsAt')
}

export const isActiveAt = (n: Notice, now: number): boolean => n.startsAt <= now && now < n.endsAt
