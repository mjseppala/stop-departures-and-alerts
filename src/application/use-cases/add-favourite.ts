import type { Actor } from '../../domain/actor'
import type { StopId } from '../../domain/timetable'
import type { AuditLog, Clock, FavouriteRepository, TimetableGateway } from '../ports'
import { NotFoundError } from '../errors'
import { authorizeUser } from '../policy'
import { actorLabel, authorizeAudited } from './audited'

/** Saves a stop for the caller. The row is keyed by the session's user id, never by an id from input (TM-I-01). */
export const addFavourite =
  (deps: { favourites: FavouriteRepository; timetable: TimetableGateway; clock: Clock; audit: AuditLog }) =>
  async (actor: Actor, input: { stopId: StopId }): Promise<void> => {
    const target = `stop:${input.stopId}`
    authorizeAudited(deps.audit, actor, 'favourite:write-own', target)
    const user = authorizeUser(actor, 'favourite:write-own')
    const stop = await deps.timetable.getStop(input.stopId)
    if (!stop) {
      deps.audit.record({ action: 'favourite:add', outcome: 'failed', actor: actorLabel(actor), target })
      throw new NotFoundError('stop')
    }
    await deps.favourites.add({ userId: user.userId, stopId: stop.id, savedAt: deps.clock.now() })
    deps.audit.record({ action: 'favourite:add', outcome: 'allowed', actor: user.userId, target })
  }
