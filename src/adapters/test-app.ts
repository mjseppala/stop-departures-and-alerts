/** Use cases wired to in-memory fakes, for transport tests (tRPC callers, REST handlers). */
import type { UseCases } from '../application/use-cases'
import { addFavourite } from '../application/use-cases/add-favourite'
import { getDepartures } from '../application/use-cases/get-departures'
import { getNotice } from '../application/use-cases/get-notice'
import { getRoute } from '../application/use-cases/get-route'
import { getStop } from '../application/use-cases/get-stop'
import { listActiveNotices } from '../application/use-cases/list-active-notices'
import { listFavourites } from '../application/use-cases/list-favourites'
import { listRoutes } from '../application/use-cases/list-routes'
import { listTimetableIds } from '../application/use-cases/list-stop-ids'
import { publishNotice } from '../application/use-cases/publish-notice'
import { removeFavourite } from '../application/use-cases/remove-favourite'
import { searchStops } from '../application/use-cases/search-stops'
import { signIn } from '../application/use-cases/sign-in'
import type { TimetableGateway } from '../application/ports'
import { fakeAudit, fakeFavourites, fakeIds, fakeNotices, fakeQueue, fakeTimetable, fixedClock, notice } from '../application/use-cases/test-fakes'

export function testApp(over: { timetable?: TimetableGateway; signInLimit?: number } = {}) {
  const timetable = over.timetable ?? fakeTimetable()
  const favourites = fakeFavourites()
  const notices = fakeNotices([notice()])
  const queue = fakeQueue()
  const audit = fakeAudit()
  const clock = fixedClock()
  let attempts = 0
  const limiter = { take: () => ++attempts <= (over.signInLimit ?? 100) }
  const credentials = { verify: async (u: string, p: string) => (p === `pw-${u}` && ['rider-a', 'rider-b', 'operator'].includes(u) ? { userId: u, role: u === 'operator' ? ('operator' as const) : ('rider' as const) } : null) }
  const useCases: UseCases = {
    listRoutes: listRoutes({ timetable }),
    listTimetableIds: listTimetableIds({ timetable }),
    getRoute: getRoute({ timetable }),
    getStop: getStop({ timetable }),
    searchStops: searchStops({ timetable }),
    getDepartures: getDepartures({ timetable, notices, clock }),
    listActiveNotices: listActiveNotices({ notices, clock }),
    getNotice: getNotice({ notices }),
    signIn: signIn({ credentials, limiter, audit }),
    listFavourites: listFavourites({ favourites, timetable }),
    addFavourite: addFavourite({ favourites, timetable, clock, audit }),
    removeFavourite: removeFavourite({ favourites, audit }),
    publishNotice: publishNotice({ timetable, queue, audit, clock, ids: fakeIds() }),
  }
  return { useCases, favourites, queue, audit }
}
