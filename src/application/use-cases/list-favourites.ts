import type { Actor } from '../../domain/actor'
import type { StopDetail, StopId } from '../../domain/timetable'
import type { FavouriteRepository, TimetableGateway } from '../ports'
import { authorizeUser } from '../policy'

export interface SavedStop {
  readonly stopId: StopId
  readonly savedAt: number
  /** Null when the stop is no longer in the timetable. */
  readonly stop: StopDetail | null
}

/** The caller's own saved stops, newest first. The user id comes from the session only (TM-I-01). */
export const listFavourites =
  (deps: { favourites: FavouriteRepository; timetable: TimetableGateway }) =>
  async (actor: Actor): Promise<readonly SavedStop[]> => {
    const user = authorizeUser(actor, 'favourite:read-own')
    const rows = await deps.favourites.list(user.userId)
    const sorted = [...rows].sort((a, b) => b.savedAt - a.savedAt)
    return Promise.all(sorted.map(async (r) => ({ stopId: r.stopId, savedAt: r.savedAt, stop: await deps.timetable.getStop(r.stopId) })))
  }
