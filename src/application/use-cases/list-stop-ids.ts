import type { Actor } from '../../domain/actor'
import type { RouteId, StopId } from '../../domain/timetable'
import type { TimetableGateway } from '../ports'
import { authorize } from '../policy'

/** Every route id and every stop id on those routes: what the build prerenders. */
export const listTimetableIds =
  (deps: { timetable: TimetableGateway }) =>
  async (actor: Actor): Promise<{ routeIds: RouteId[]; stopIds: StopId[] }> => {
    authorize(actor, 'timetable:read')
    const routes = await deps.timetable.listRoutes()
    const stopIds = new Set<StopId>()
    for (const r of routes) {
      const detail = await deps.timetable.getRoute(r.id)
      for (const d of detail?.directions ?? []) for (const s of d.stops) stopIds.add(s.id)
    }
    return { routeIds: routes.map((r) => r.id), stopIds: [...stopIds] }
  }
