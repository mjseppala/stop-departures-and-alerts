import { z } from 'zod'
import type { RouteDirection } from '../../../domain/timetable'
import { graphql, getFragmentData, type FragmentType } from './gql'
import { mapStop } from './stop'

export const DirectionFields = graphql(`
  fragment DirectionFields on Pattern {
    directionId
    headsign
    stops {
      ...StopFields
    }
  }
`)

const DirectionShape = z.object({
  directionId: z.union([z.literal(0), z.literal(1)]),
  headsign: z.string().nullish(),
  stops: z.array(z.looseObject({})).nullish(),
})

export function mapDirection(ref: FragmentType<typeof DirectionFields>): RouteDirection {
  const fields = getFragmentData(DirectionFields, ref)
  const p = DirectionShape.parse(fields)
  return { directionId: p.directionId, headsign: p.headsign ?? '', stops: (fields.stops ?? []).map(mapStop) }
}

/** A route has several patterns per direction (short turns, depot runs); the one with the most stops stands for the direction. */
export function pickDirections(patterns: readonly RouteDirection[]): RouteDirection[] {
  const best = new Map<0 | 1, RouteDirection>()
  for (const p of patterns) {
    const current = best.get(p.directionId)
    if (!current || p.stops.length > current.stops.length) best.set(p.directionId, p)
  }
  return [...best.values()].sort((a, b) => a.directionId - b.directionId)
}
