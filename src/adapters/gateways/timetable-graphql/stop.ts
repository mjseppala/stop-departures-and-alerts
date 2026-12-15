import { z } from 'zod'
import type { Stop } from '../../../domain/timetable'
import { graphql, getFragmentData, type FragmentType } from './gql'

export const StopFields = graphql(`
  fragment StopFields on Stop {
    gtfsId
    name
    code
    platformCode
    lat
    lon
    wheelchairBoarding
  }
`)

const blankToNull = (s: string | null | undefined) => (s && s.trim() !== '' ? s.trim() : null)

const StopShape = z.object({
  gtfsId: z.string().min(1),
  name: z.string(),
  code: z.string().nullish(),
  platformCode: z.string().nullish(),
  lat: z.number(),
  lon: z.number(),
  wheelchairBoarding: z.enum(['POSSIBLE', 'NOT_POSSIBLE', 'NO_INFORMATION']).nullish(),
})

export function mapStop(ref: FragmentType<typeof StopFields>): Stop {
  const s = StopShape.parse(getFragmentData(StopFields, ref))
  return {
    id: s.gtfsId,
    name: s.name,
    code: blankToNull(s.code),
    platformCode: blankToNull(s.platformCode),
    lat: s.lat,
    lon: s.lon,
    wheelchairBoarding: s.wheelchairBoarding ?? 'NO_INFORMATION',
  }
}
