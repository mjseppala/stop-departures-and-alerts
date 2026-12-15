import 'server-only'
import { randomUUID } from 'node:crypto'
import { revalidateTag } from 'next/cache'
import { connection } from 'next/server'
import type { Handler } from '../adapters/rest/handlers'
import { GENERIC_DETAIL, problem } from '../adapters/rest/problem'
import { logServerError } from '../adapters/logging/audit-log'
import { clientKeyFrom } from '../adapters/session/client-key'
import { getApp } from './composition-root'

type RouteContext = { params?: Promise<Record<string, string | string[]>> }

/** Turns a REST handler into a route handler: per-request dependencies, then the handler. Nothing else. */
export function restRoute(handler: Handler) {
  return async (req: Request, ctx: RouteContext): Promise<Response> => {
    await connection()
    const requestId = randomUUID()
    try {
      const app = await getApp(requestId)
      const params = Object.fromEntries(Object.entries((await ctx.params) ?? {}).map(([k, v]) => [k, Array.isArray(v) ? v.join('/') : v]))
      return await handler(
        {
          useCases: app.useCases,
          session: app.adapters.session,
          revalidateSecret: app.adapters.revalidateSecret,
          revalidateTimetable: () => revalidateTag('timetable', 'max'),
          clientKey: clientKeyFrom(req.headers.get('x-forwarded-for'), app.adapters.trustedProxyHops),
          requestId,
          log: (e) => logServerError(requestId, `rest:${new URL(req.url).pathname}`, e),
          now: () => app.adapters.clock.now(),
        },
        req,
        params,
      )
    } catch (e) {
      // Start-up failures (configuration) land here: logged, never shown.
      logServerError(requestId, 'rest:start', e)
      return problem(500, GENERIC_DETAIL, { headers: { 'x-request-id': requestId } })
    }
  }
}
