import type { Actor } from '../../domain/actor'
import type { RouteDetail, RouteId } from '../../domain/timetable'
import type { TimetableGateway } from '../ports'
import { NotFoundError } from '../errors'
import { authorize } from '../policy'

export const getRoute =
  (deps: { timetable: TimetableGateway }) =>
  async (actor: Actor, input: { id: RouteId }): Promise<RouteDetail> => {
    authorize(actor, 'timetable:read')
    const route = await deps.timetable.getRoute(input.id)
    if (!route) throw new NotFoundError('route')
    return route
  }
