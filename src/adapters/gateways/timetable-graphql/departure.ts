import { z } from 'zod'
import type { Departure } from '../../../domain/timetable'
import { graphql, getFragmentData, type FragmentType } from './gql'

export const DepartureFields = graphql(`
  fragment DepartureFields on Stoptime {
    serviceDay
    scheduledDeparture
    realtimeDeparture
    departureDelay
    realtime
    realtimeState
    headsign
    trip {
      route {
        gtfsId
        shortName
      }
    }
  }
`)

const seconds = z.number().int()

const DepartureShape = z.object({
  serviceDay: seconds,
  scheduledDeparture: seconds,
  realtimeDeparture: seconds,
  departureDelay: seconds,
  realtime: z.boolean(),
  realtimeState: z.enum(['SCHEDULED', 'UPDATED', 'CANCELED', 'ADDED', 'MODIFIED']),
  headsign: z.string().nullish(),
  trip: z.object({ route: z.object({ gtfsId: z.string().min(1), shortName: z.string().nullish() }) }),
})

export function mapDeparture(ref: FragmentType<typeof DepartureFields>): Departure {
  const d = DepartureShape.parse(getFragmentData(DepartureFields, ref))
  return {
    routeId: d.trip.route.gtfsId,
    routeShortName: d.trip.route.shortName ?? '',
    headsign: d.headsign ?? '',
    serviceDay: d.serviceDay,
    scheduledDeparture: d.scheduledDeparture,
    realtimeDeparture: d.realtimeDeparture,
    departureDelay: d.departureDelay,
    realtime: d.realtime,
    realtimeState: d.realtimeState,
  }
}
