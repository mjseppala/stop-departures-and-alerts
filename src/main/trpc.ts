import 'server-only'
import { randomUUID } from 'node:crypto'
import { fetchRequestHandler } from '@trpc/server/adapters/fetch'
import { appRouter } from '../adapters/trpc/routers/_app'
import { logServerError } from '../adapters/logging/audit-log'
import { getApp } from './composition-root'
import { getActor } from './request'

/** The tRPC endpoint: context from the verified session cookie; never cached (TM-I-04). */
export function trpcHandler(req: Request): Promise<Response> {
  const requestId = randomUUID()
  return fetchRequestHandler({
    endpoint: '/api/trpc',
    req,
    router: appRouter,
    maxBatchSize: 10,
    createContext: async () => {
      const [app, actor] = await Promise.all([getApp(requestId), getActor()])
      return { actor, useCases: app.useCases }
    },
    responseMeta: () => ({ headers: new Headers({ 'cache-control': 'private, no-store' }) }),
    onError: ({ error, path }) => {
      if (error.code === 'INTERNAL_SERVER_ERROR') logServerError(requestId, `trpc:${path ?? '?'}`, error.cause ?? error)
    },
  })
}
