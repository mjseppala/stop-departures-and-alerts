import { z } from 'zod'
import type { Route } from '../../../domain/timetable'
import { graphql, getFragmentData, type FragmentType } from './gql'

export const RouteFields = graphql(`
  fragment RouteFields on Route {
    gtfsId
    shortName
    longName
  }
`)

const RouteShape = z.object({ gtfsId: z.string().min(1), shortName: z.string().nullish(), longName: z.string().nullish() })

export function mapRoute(ref: FragmentType<typeof RouteFields>): Route {
  const r = RouteShape.parse(getFragmentData(RouteFields, ref))
  return { id: r.gtfsId, shortName: r.shortName ?? '', longName: r.longName ?? '' }
}
