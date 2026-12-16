import 'server-only'
import { logServerError } from '../adapters/logging/audit-log'
import { getApp, type App } from './composition-root'
import { getActor } from './request'

/** What every Server Action needs: the app for this request, the verified actor and a logger with the request id. */
export async function actionContext(name: string) {
  const [app, actor]: [App, Awaited<ReturnType<typeof getActor>>] = await Promise.all([getApp(), getActor()])
  return { app, actor, log: (e: unknown) => logServerError(app.requestId(), `action:${name}`, e) }
}
