import { router } from '../init'
import { departuresRouter } from './departures'
import { favouritesRouter } from './favourites'
import { noticesRouter } from './notices'
import { sessionRouter } from './session'
import { stopsRouter } from './stops'

/** The app's private API: browser code of this app only, unversioned, deployed with it. */
export const appRouter = router({
  stops: stopsRouter,
  departures: departuresRouter,
  notices: noticesRouter,
  favourites: favouritesRouter,
  session: sessionRouter,
})

export type AppRouter = typeof appRouter
