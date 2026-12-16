import { z } from 'zod'
import 'zod-openapi'

/** What leaves the server: the output schemas of tRPC and REST, and the props of pages. */

export const LineVM = z.object({ id: z.string(), shortName: z.string(), longName: z.string() }).meta({ id: 'Line' })

export const StopVM = z
  .object({
    id: z.string(),
    name: z.string(),
    code: z.string().nullable(),
    platform: z.string().nullable(),
    wheelchair: z.string().meta({ description: 'Wheelchair boarding in words' }),
    lines: z.array(LineVM),
  })
  .meta({ id: 'Stop' })

export const StopSummaryVM = z.object({ id: z.string(), name: z.string(), code: z.string().nullable(), platform: z.string().nullable() }).meta({ id: 'StopSummary' })

export const RouteVM = z
  .object({
    id: z.string(),
    shortName: z.string(),
    longName: z.string(),
    directions: z.array(z.object({ directionId: z.number().int(), headsign: z.string(), stops: z.array(StopSummaryVM) })),
  })
  .meta({ id: 'Route' })

export const DepartureVM = z
  .object({
    line: z.string(),
    routeId: z.string(),
    headsign: z.string(),
    time: z.string().meta({ description: 'Expected departure, HH:mm in Europe/Helsinki' }),
    scheduledTime: z.string(),
    iso: z.string().meta({ description: 'Expected departure, RFC 3339' }),
    status: z.string().meta({ description: 'on time, 3 min late, 1 min early, cancelled or scheduled' }),
    cancelled: z.boolean(),
    realtime: z.boolean(),
    minutesAway: z.number().int(),
  })
  .meta({ id: 'Departure' })

export const NoticeVM = z
  .object({
    id: z.string(),
    routeIds: z.array(z.string()),
    lines: z.array(z.string()),
    headline: z.string(),
    description: z.string(),
    severity: z.enum(['INFO', 'WARNING', 'SEVERE']),
    severityText: z.string(),
    startsAt: z.string(),
    endsAt: z.string(),
    startsAtText: z.string(),
    endsAtText: z.string(),
    publishedAt: z.string(),
  })
  .meta({ id: 'Notice' })

export const BoardVM = z
  .object({
    stop: StopVM,
    departures: z.array(DepartureVM),
    partial: z.boolean().meta({ description: 'True when the upstream answered with errors and some data' }),
    notices: z.array(NoticeVM),
    retrievedAt: z.string(),
    retrievedAtText: z.string(),
  })
  .meta({ id: 'DepartureBoard' })

export const SavedStopVM = z.object({ stopId: z.string(), name: z.string(), code: z.string().nullable(), savedAt: z.string(), inTimetable: z.boolean() }).meta({ id: 'SavedStop' })

export const pageOf = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item), nextCursor: z.string().nullable() })

export const StopPageVM = pageOf(StopSummaryVM)
export const NoticePageVM = pageOf(NoticeVM)

export const SessionVM = z.discriminatedUnion('signedIn', [
  z.object({ signedIn: z.literal(false) }),
  z.object({ signedIn: z.literal(true), name: z.string(), role: z.enum(['rider', 'operator']) }),
])

export type LineView = z.infer<typeof LineVM>
export type StopView = z.infer<typeof StopVM>
export type StopSummaryView = z.infer<typeof StopSummaryVM>
export type RouteView = z.infer<typeof RouteVM>
export type DepartureView = z.infer<typeof DepartureVM>
export type NoticeView = z.infer<typeof NoticeVM>
export type BoardView = z.infer<typeof BoardVM>
export type SavedStopView = z.infer<typeof SavedStopVM>
export type PageView<T> = { items: T[]; nextCursor: string | null }
export type SessionView = z.infer<typeof SessionVM>
