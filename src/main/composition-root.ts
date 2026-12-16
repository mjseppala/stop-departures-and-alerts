import 'server-only'
import { randomUUID } from 'node:crypto'
import type { AuditLog, Clock, CredentialVerifier, FavouriteRepository, IdGenerator, NoticeQueue, NoticeRepository, RateLimiter, TimetableGateway } from '../application/ports'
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
import { DEFAULT_UPSTREAM_URL, upstreamConfigFromEnv } from '../adapters/gateways/timetable-graphql/outbound'
import { createTimetableGateway } from '../adapters/gateways/timetable-graphql/gateway'
import { createAuditLog } from '../adapters/logging/audit-log'
import { createDemoCredentials } from '../adapters/session/credentials'
import { createMemoryRateLimiter } from '../adapters/session/rate-limiter'
import { createSessionCodec, type SessionCodec } from '../adapters/session/session'
import { createClock, ids } from './clock-ids'
import { loadConfig, type Config } from './config'
import { buildStores } from './stores'

export interface Adapters {
  timetable: TimetableGateway
  favourites: FavouriteRepository
  notices: NoticeRepository
  queue: NoticeQueue
  credentials: CredentialVerifier
  limiter: RateLimiter
  clock: Clock
  ids: IdGenerator
  session: SessionCodec
  revalidateSecret: string
  trustedProxyHops: number
}

export interface App {
  /** Made on first use, so prerendering never reads randomness before a request-time API. */
  readonly requestId: () => string
  readonly useCases: UseCases
  readonly adapters: Adapters
}

const SIGN_IN_BUDGET = { limit: 5, windowMs: 60_000 }

/** Builds every adapter from a validated configuration. The one place real implementations are chosen. */
export function buildAdapters(config: Config): Adapters {
  // The allow-list and https rule of the outbound module apply to the configured URL (TM-S-03).
  const timetable = createTimetableGateway({ fetch: (input, init) => fetch(input, init), ...upstreamConfigFromEnv({ SDA_TIMETABLE_GRAPHQL_URL: config.SDA_TIMETABLE_GRAPHQL_URL, SDA_DIGITRANSIT_KEY: config.SDA_DIGITRANSIT_KEY }) })
  return {
    timetable,
    ...buildStores(config),
    credentials: createDemoCredentials(config.SDA_DEMO_USERS),
    limiter: createMemoryRateLimiter(SIGN_IN_BUDGET),
    clock: createClock(config.DEMO_NOW),
    ids,
    session: createSessionCodec(config.SDA_SESSION_SECRET),
    revalidateSecret: config.SDA_REVALIDATE_SECRET,
    trustedProxyHops: config.SDA_TRUSTED_PROXY_HOPS,
  }
}

/** Wires the use cases to the adapters. The audit log is per request, so each event carries its request id. */
export function buildUseCases(a: Adapters, audit: AuditLog): UseCases {
  const { timetable, favourites, notices, queue, clock } = a
  return {
    listRoutes: listRoutes({ timetable }),
    listTimetableIds: listTimetableIds({ timetable }),
    getRoute: getRoute({ timetable }),
    getStop: getStop({ timetable }),
    searchStops: searchStops({ timetable }),
    getDepartures: getDepartures({ timetable, notices, clock }),
    listActiveNotices: listActiveNotices({ notices, clock }),
    getNotice: getNotice({ notices }),
    signIn: signIn({ credentials: a.credentials, limiter: a.limiter, audit }),
    listFavourites: listFavourites({ favourites, timetable }),
    addFavourite: addFavourite({ favourites, timetable, clock, audit }),
    removeFavourite: removeFavourite({ favourites, audit }),
    publishNotice: publishNotice({ timetable, queue, audit, clock, ids: a.ids }),
  }
}

/** During `next build` only the timetable exists: the gateway, bound in process to the upstream built from the fixture. */
async function buildTimeAdapters(): Promise<Adapters> {
  const { createUpstream } = await import('../../upstream-timetable/src/upstream')
  const upstream = createUpstream({ now: () => Date.now(), root: process.cwd() })
  const timetable = createTimetableGateway({ fetch: (input, init) => upstream.fetch(input, init), url: DEFAULT_UPSTREAM_URL })
  const absent = (name: string) =>
    new Proxy({} as never, {
      get() {
        throw new Error(`${name} is not available during next build; only the timetable is`)
      },
    })
  return {
    timetable,
    favourites: absent('favourites'),
    notices: absent('notices'),
    queue: absent('queue'),
    credentials: absent('credentials'),
    limiter: absent('limiter'),
    clock: { now: () => Date.now() },
    ids,
    session: absent('session'),
    revalidateSecret: '',
    trustedProxyHops: 0,
  }
}

export const isBuildPhase = (): boolean => process.env.NEXT_PHASE === 'phase-production-build'

let adapters: Promise<Adapters> | undefined

/** One set of adapters per process, built on first use (the environment is read then, not at import). */
function getAdapters(): Promise<Adapters> {
  adapters ??= isBuildPhase() ? buildTimeAdapters() : Promise.resolve().then(() => buildAdapters(loadConfig(process.env)))
  // A failed start is not cached, so a fixed environment is picked up without a stale error.
  adapters.catch(() => {
    adapters = undefined
  })
  return adapters
}

export async function getApp(given?: string): Promise<App> {
  const a = await getAdapters()
  let id = given
  const requestId = () => (id ??= randomUUID())
  return { requestId, adapters: a, useCases: buildUseCases(a, createAuditLog({ requestId })) }
}
