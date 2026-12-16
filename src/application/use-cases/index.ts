import type { addFavourite } from './add-favourite'
import type { getDepartures } from './get-departures'
import type { getNotice } from './get-notice'
import type { getRoute } from './get-route'
import type { getStop } from './get-stop'
import type { listActiveNotices } from './list-active-notices'
import type { listFavourites } from './list-favourites'
import type { listRoutes } from './list-routes'
import type { listTimetableIds } from './list-stop-ids'
import type { publishNotice } from './publish-notice'
import type { removeFavourite } from './remove-favourite'
import type { searchStops } from './search-stops'
import type { signIn } from './sign-in'

/** The use cases, ready to call: what the composition root hands to every transport. */
export interface UseCases {
  listRoutes: ReturnType<typeof listRoutes>
  listTimetableIds: ReturnType<typeof listTimetableIds>
  getRoute: ReturnType<typeof getRoute>
  getStop: ReturnType<typeof getStop>
  searchStops: ReturnType<typeof searchStops>
  getDepartures: ReturnType<typeof getDepartures>
  listActiveNotices: ReturnType<typeof listActiveNotices>
  getNotice: ReturnType<typeof getNotice>
  signIn: ReturnType<typeof signIn>
  listFavourites: ReturnType<typeof listFavourites>
  addFavourite: ReturnType<typeof addFavourite>
  removeFavourite: ReturnType<typeof removeFavourite>
  publishNotice: ReturnType<typeof publishNotice>
}
