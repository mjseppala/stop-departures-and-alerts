import { UpstreamUnavailableError } from '../../../application/errors'

/**
 * The only module that sends HTTP to the timetable upstream (TM-S-03). The target comes from configuration,
 * never from a request; it must be on the allow-list, use https unless it is the local service, and no
 * redirect is followed. Every call has a timeout and a cap on the response size (TM-D-01).
 */
export const ALLOWED_HOSTS: ReadonlySet<string> = new Set(['127.0.0.1:4000', 'api.digitransit.fi'])
export const DEFAULT_UPSTREAM_URL = 'http://127.0.0.1:4000/graphql'

export interface OutboundOptions {
  /** Real `fetch`, or the upstream's in-process `yoga.fetch`. */
  fetch: (input: URL, init: RequestInit) => Response | Promise<Response>
  url: string
  /** Digitransit subscription key, sent as a header; never logged or put in an error. */
  key?: string
  timeoutMs?: number
  maxBytes?: number
}

/** Throws (a configuration error at start-up) unless the URL is an allowed upstream. */
export function checkUpstreamUrl(raw: string): URL {
  const url = new URL(raw)
  if (!ALLOWED_HOSTS.has(url.host)) throw new Error('timetable upstream host is not on the allow-list')
  if (url.username || url.password) throw new Error('timetable upstream URL must not carry credentials')
  const loopback = url.hostname === '127.0.0.1'
  if (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) throw new Error('timetable upstream must use https')
  return url
}

/** The live switch: SDA_TIMETABLE_GRAPHQL_URL (default: the local service) and SDA_DIGITRANSIT_KEY. */
export function upstreamConfigFromEnv(env: Record<string, string | undefined>): { url: string; key?: string } {
  const url = checkUpstreamUrl(env.SDA_TIMETABLE_GRAPHQL_URL || DEFAULT_UPSTREAM_URL).toString()
  return env.SDA_DIGITRANSIT_KEY ? { url, key: env.SDA_DIGITRANSIT_KEY } : { url }
}

async function readCapped(res: Response, maxBytes: number): Promise<string> {
  if (Number(res.headers.get('content-length') ?? 0) > maxBytes) throw new UpstreamUnavailableError('response too large')
  if (!res.body) return ''
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maxBytes) {
      await reader.cancel()
      throw new UpstreamUnavailableError('response too large')
    }
    chunks.push(value)
  }
  return new TextDecoder().decode(Buffer.concat(chunks))
}

/** Returns a function that POSTs one GraphQL request and resolves to the parsed JSON body (unvalidated). */
export function createOutbound({ fetch, url, key, timeoutMs = 3000, maxBytes = 2_000_000 }: OutboundOptions) {
  const target = checkUpstreamUrl(url)
  const headers: Record<string, string> = {
    accept: 'application/graphql-response+json, application/json',
    'content-type': 'application/json',
  }
  if (key) headers['digitransit-subscription-key'] = key

  return async function post(payload: { query: string; variables?: unknown }): Promise<unknown> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    // The race also ends a call whose fetch ignores the abort signal.
    const timedOut = new Promise<never>((_, reject) => controller.signal.addEventListener('abort', () => reject(new Error('timeout'))))
    const work = (async () => {
      const res = await fetch(target, { method: 'POST', headers, body: JSON.stringify(payload), redirect: 'error', signal: controller.signal })
      // `redirect: 'error'` covers real fetch; this covers a fetch that ignores it (an in-process one).
      if (res.redirected || (res.status >= 300 && res.status < 400)) throw new UpstreamUnavailableError('redirect refused')
      if (res.status >= 500) throw new UpstreamUnavailableError(`status ${res.status}`)
      const text = await readCapped(res, maxBytes)
      try {
        return JSON.parse(text) as unknown
      } catch {
        throw new UpstreamUnavailableError('response is not JSON')
      }
    })()
    work.catch(() => {}) // a late failure after the timeout has already been reported
    try {
      return await Promise.race([work, timedOut])
    } catch (e) {
      if (e instanceof UpstreamUnavailableError) throw e
      throw new UpstreamUnavailableError(controller.signal.aborted ? 'timeout' : 'network error')
    } finally {
      clearTimeout(timer)
    }
  }
}
