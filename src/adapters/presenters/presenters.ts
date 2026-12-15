import type { SavedStop } from '../../application/use-cases/list-favourites'
import type { DepartureBoard } from '../../application/use-cases/get-departures'
import type { Page } from '../../application/ports'
import type { Notice } from '../../domain/notice'
import { delayMinutes, departureTime, isCancelled, scheduledTime, type Departure, type Route, type RouteDetail, type Stop, type StopDetail } from '../../domain/timetable'
import { TIME_ZONE } from '../contracts/time'
import type { BoardView, DepartureView, LineView, NoticeView, PageView, RouteView, SavedStopView, StopSummaryView, StopView } from '../contracts/view-models'

const clockFormat = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const dateTimeFormat = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export const clockTime = (ms: number): string => clockFormat.format(new Date(ms))
export const dateTime = (ms: number): string => dateTimeFormat.format(new Date(ms))

const WHEELCHAIR: Record<Stop['wheelchairBoarding'], string> = {
  POSSIBLE: 'Wheelchair boarding possible',
  NOT_POSSIBLE: 'Wheelchair boarding not possible',
  NO_INFORMATION: 'No wheelchair information',
}

const SEVERITY: Record<Notice['severity'], string> = { INFO: 'Information', WARNING: 'Warning', SEVERE: 'Severe disruption' }

export const presentLine = (r: Route): LineView => ({ id: r.id, shortName: r.shortName, longName: r.longName })

export const presentStopSummary = (s: Stop): StopSummaryView => ({ id: s.id, name: s.name, code: s.code, platform: s.platformCode })

export const presentStop = (s: StopDetail): StopView => ({
  ...presentStopSummary(s),
  wheelchair: WHEELCHAIR[s.wheelchairBoarding],
  lines: [...s.routes].sort((a, b) => a.shortName.localeCompare(b.shortName, 'en', { numeric: true })).map(presentLine),
})

export const presentRoute = (r: RouteDetail): RouteView => ({
  ...presentLine(r),
  directions: r.directions.map((d) => ({ directionId: d.directionId, headsign: d.headsign, stops: d.stops.map(presentStopSummary) })),
})

/** Status in words, never colour alone. */
export function departureStatus(d: Departure): string {
  if (isCancelled(d)) return 'cancelled'
  if (!d.realtime) return 'scheduled'
  const late = delayMinutes(d)
  if (late === 0) return 'on time'
  return late > 0 ? `${late} min late` : `${-late} min early`
}

export function presentDeparture(d: Departure, nowMs: number): DepartureView {
  const at = departureTime(d) * 1000
  return {
    line: d.routeShortName,
    routeId: d.routeId,
    headsign: d.headsign,
    time: clockTime(at),
    scheduledTime: clockTime(scheduledTime(d) * 1000),
    iso: new Date(at).toISOString(),
    status: departureStatus(d),
    cancelled: isCancelled(d),
    realtime: d.realtime,
    minutesAway: Math.max(0, Math.floor((at - nowMs) / 60_000)),
  }
}

export function presentNotice(n: Notice, lineNames: ReadonlyMap<string, string> = new Map()): NoticeView {
  return {
    id: n.id,
    routeIds: [...n.routeIds],
    lines: n.routeIds.map((id) => lineNames.get(id) ?? id),
    headline: n.headline,
    description: n.description,
    severity: n.severity,
    severityText: SEVERITY[n.severity],
    startsAt: new Date(n.startsAt).toISOString(),
    endsAt: new Date(n.endsAt).toISOString(),
    startsAtText: dateTime(n.startsAt),
    endsAtText: dateTime(n.endsAt),
    publishedAt: new Date(n.publishedAt).toISOString(),
  }
}

export const lineNamesOf = (routes: readonly Route[]): Map<string, string> => new Map(routes.map((r) => [r.id, r.shortName]))

export function presentBoard(b: DepartureBoard): BoardView {
  const names = lineNamesOf(b.stop.routes)
  return {
    stop: presentStop(b.stop),
    departures: b.departures.map((d) => presentDeparture(d, b.retrievedAt)),
    partial: b.partial,
    notices: b.notices.map((n) => presentNotice(n, names)),
    retrievedAt: new Date(b.retrievedAt).toISOString(),
    retrievedAtText: clockTime(b.retrievedAt),
  }
}

export const presentPage = <T, V>(page: Page<T>, item: (t: T) => V): PageView<V> => ({
  items: page.items.map(item),
  nextCursor: page.hasNextPage ? page.endCursor : null,
})

export const presentSavedStop = (s: SavedStop): SavedStopView => ({
  stopId: s.stopId,
  name: s.stop?.name ?? s.stopId,
  code: s.stop?.code ?? null,
  savedAt: new Date(s.savedAt).toISOString(),
  inTimetable: s.stop !== null,
})
