import type { Actor } from '../../domain/actor'
import type { Stop } from '../../domain/timetable'
import type { Page, TimetableGateway } from '../ports'
import { authorize } from '../policy'

export const searchStops =
  (deps: { timetable: TimetableGateway }) =>
  async (actor: Actor, input: { name: string; first: number; after?: string }): Promise<Page<Stop>> => {
    authorize(actor, 'timetable:read')
    return deps.timetable.searchStops(input.name, { first: input.first, after: input.after })
  }
