import type { Actor } from '../../domain/actor'
import type { StopId } from '../../domain/timetable'
import type { AuditLog, FavouriteRepository } from '../ports'
import { NotFoundError } from '../errors'
import { authorizeUser } from '../policy'
import { authorizeAudited } from './audited'

/** Removes one of the caller's own saved stops; someone else's or an absent one is NotFound (TM-I-01). */
export const removeFavourite =
  (deps: { favourites: FavouriteRepository; audit: AuditLog }) =>
  async (actor: Actor, input: { stopId: StopId }): Promise<void> => {
    const target = `stop:${input.stopId}`
    authorizeAudited(deps.audit, actor, 'favourite:write-own', target)
    const user = authorizeUser(actor, 'favourite:write-own')
    const removed = await deps.favourites.remove(user.userId, input.stopId)
    if (!removed) {
      deps.audit.record({ action: 'favourite:remove', outcome: 'failed', actor: user.userId, target })
      throw new NotFoundError('favourite')
    }
    deps.audit.record({ action: 'favourite:remove', outcome: 'allowed', actor: user.userId, target })
  }
