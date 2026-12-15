import { z } from 'zod'
import { UpstreamUnavailableError } from '../../../application/errors'
import type { Page, PageRequest, TimetableGateway } from '../../../application/ports'
import { DomainError } from '../../../domain/errors'
import type { Departure, Stop } from '../../../domain/timetable'
import { mapDeparture } from './departure'
import { mapDirection, pickDirections } from './direction'
import type { TypedDocumentString } from './gql/graphql'
import { DemoRoutesQuery, RouteDetailQuery, StopDeparturesQuery, StopDetailQuery, StopSearchQuery } from './operations'
import { createOutbound, type OutboundOptions } from './outbound'
import { mapRoute } from './route'
import { mapStop } from './stop'

export type TimetableGatewayOptions = OutboundOptions

/** A GraphQL response: data, errors or both (a partial response). Anything else is not a usable answer. */
const Envelope = z.object({
  data: z.record(z.string(), z.unknown()).nullish(),
  errors: z.array(z.looseObject({ message: z.string() })).nullish(),
})

const MAX_PAGE = 50
const encodeCursor = (offset: number) => Buffer.from(`o:${offset}`).toString('base64url')
function decodeCursor(cursor: string | undefined): number {
  if (cursor === undefined) return 0
  const m = /^o:(\d{1,6})$/.exec(Buffer.from(cursor, 'base64url').toString('utf8'))
  if (!m) throw new DomainError('INVALID_INPUT', 'after')
  return Number(m[1])
}

/** A failed check (ZodError) or a wrong container type (TypeError) means the upstream sent something unusable. */
function mapped<T>(fn: () => T): T {
  try {
    return fn()
  } catch (e) {
    if (e instanceof z.ZodError || e instanceof TypeError) throw new UpstreamUnavailableError('unexpected response shape')
    throw e
  }
}

const present = <T>(v: T | null | undefined): v is T => v !== null && v !== undefined

/**
 * TimetableGateway over the GraphQL upstream (the local service or Digitransit). HTTP failure, or errors
 * without data, throw UpstreamUnavailableError; errors beside data give what mapped, flagged partial.
 * Departure times are Unix seconds, as the upstream counts them.
 */
export function createTimetableGateway(options: TimetableGatewayOptions): TimetableGateway {
  const post = createOutbound(options)

  async function run<R, V>(doc: TypedDocumentString<R, V>, variables: V): Promise<{ data: R; partial: boolean }> {
    const body = Envelope.safeParse(await post({ query: doc.toString(), variables }))
    if (!body.success) throw new UpstreamUnavailableError('not a GraphQL response')
    if (!body.data.data) throw new UpstreamUnavailableError(body.data.errors?.length ? 'upstream returned errors' : 'empty response')
    // The shape inside `data` is checked field by field by each mapper.
    return { data: body.data.data as R, partial: (body.data.errors?.length ?? 0) > 0 }
  }

  /** A missing object in a partial answer may be an error, not absence, so it is not reported as "not found". */
  const orNull = <T>(value: T | null | undefined, partial: boolean): T | null => {
    if (present(value)) return value
    if (partial) throw new UpstreamUnavailableError('upstream returned errors')
    return null
  }

  return {
    async listRoutes() {
      const { data } = await run(DemoRoutesQuery, {})
      return mapped(() => [data.line4, data.line9].filter(present).map(mapRoute))
    },

    async getRoute(id) {
      const { data, partial } = await run(RouteDetailQuery, { id })
      const route = orNull(data.route, partial)
      return route && mapped(() => ({ ...mapRoute(route), directions: pickDirections((route.patterns ?? []).filter(present).map(mapDirection)) }))
    },

    async getStop(id) {
      const { data, partial } = await run(StopDetailQuery, { id })
      const stop = orNull(data.stop, partial)
      return stop && mapped(() => ({ ...mapStop(stop), routes: (stop.routes ?? []).map(mapRoute) }))
    },

    async searchStops(name: string, page: PageRequest): Promise<Page<Stop>> {
      if (!Number.isInteger(page.first) || page.first < 1 || page.first > MAX_PAGE) throw new DomainError('INVALID_INPUT', 'first')
      const offset = decodeCursor(page.after)
      const { data } = await run(StopSearchQuery, { name })
      // Digitransit's `stops` is a plain list, so paging happens here.
      const all = mapped(() => (data.stops ?? []).filter(present).map(mapStop))
      const items = all.slice(offset, offset + page.first)
      return { items, endCursor: items.length > 0 ? encodeCursor(offset + items.length) : null, hasNextPage: offset + items.length < all.length }
    },

    async departures(stopId, { startTime, count }) {
      const { data, partial } = await run(StopDeparturesQuery, { id: stopId, startTime, count })
      const departures: Departure[] = mapped(() => (data.stop?.stoptimesWithoutPatterns ?? []).filter(present).map(mapDeparture))
      return { departures, partial }
    },
  }
}
