import { LIMITS } from '../contracts/limits'
import { problem } from './problem'

export function json(data: unknown, init: { status?: number; cacheControl: string; headers?: Record<string, string> }): Response {
  return new Response(JSON.stringify(data), {
    status: init.status ?? 200,
    headers: { 'content-type': 'application/json', 'cache-control': init.cacheControl, ...init.headers },
  })
}

export const noContent = (cacheControl: string): Response => new Response(null, { status: 204, headers: { 'cache-control': cacheControl } })

/** Reads a JSON body of at most 16 KB (TM-D-02). Returns a problem Response instead of throwing. */
export async function readJson(req: Request, maxBytes: number = LIMITS.bodyMaxBytes): Promise<{ ok: true; value: unknown } | { ok: false; response: Response }> {
  const type = req.headers.get('content-type') ?? ''
  if (!/^application\/json(;|$)/i.test(type)) return { ok: false, response: problem(415, 'Send the body as application/json.') }
  if (Number(req.headers.get('content-length') ?? 0) > maxBytes) return { ok: false, response: problem(413, `The body may be at most ${maxBytes} bytes.`) }
  const chunks: Uint8Array[] = []
  let size = 0
  if (req.body) {
    const reader = req.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) {
        await reader.cancel()
        return { ok: false, response: problem(413, `The body may be at most ${maxBytes} bytes.`) }
      }
      chunks.push(value)
    }
  }
  try {
    return { ok: true, value: JSON.parse(new TextDecoder().decode(Buffer.concat(chunks))) }
  } catch {
    return { ok: false, response: problem(400, 'The body is not valid JSON.') }
  }
}

/** Query string to a plain object; a repeated key keeps its last value. */
export const queryOf = (req: Request): Record<string, string> => Object.fromEntries(new URL(req.url).searchParams)
