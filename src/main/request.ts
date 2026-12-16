import 'server-only'
import { cookies, headers } from 'next/headers'
import { connection } from 'next/server'
import type { Actor } from '../domain/actor'
import { clientKeyFrom } from '../adapters/session/client-key'
import { SESSION_COOKIE } from '../adapters/session/session'
import { getApp } from './composition-root'

/** The caller, from the session cookie verified on this request (never from the page or the client). */
export async function getActor(): Promise<Actor> {
  // The cookie first: it marks the render as per request before anything else runs.
  const jar = await cookies()
  // Verifying reads the clock (token expiry). With per-link prefetching, cookies alone do not mark the render as per
  // request; connection() does (docs: messages/next-prerender-runtime-current-time).
  await connection()
  const app = await getApp()
  return app.adapters.session.verify(jar.get(SESSION_COOKIE)?.value)
}

/** The key the sign-in limiter counts per client; only proxies we run are trusted (SDA_TRUSTED_PROXY_HOPS). */
export async function clientKey(): Promise<string> {
  const h = await headers()
  const app = await getApp()
  return clientKeyFrom(h.get('x-forwarded-for'), app.adapters.trustedProxyHops)
}
