import type { Actor } from '../../domain/actor'
import type { Route } from '../../domain/timetable'
import type { TimetableGateway } from '../ports'
import { authorize } from '../policy'

export const listRoutes =
  (deps: { timetable: TimetableGateway }) =>
  async (actor: Actor): Promise<readonly Route[]> => {
    authorize(actor, 'timetable:read')
    return deps.timetable.listRoutes()
  }
