import { z } from 'zod'
import { ForbiddenError, NotFoundError, RateLimitedError, UnauthenticatedError, UpstreamUnavailableError } from '../../application/errors'
import { DomainError } from '../../domain/errors'

export const NO_STORE = 'no-store'
export const PRIVATE = 'private, no-store'
export const PUBLIC_TIMETABLE = 'public, max-age=30'

const TITLES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  413: 'Content Too Large',
  415: 'Unsupported Media Type',
  422: 'Unprocessable Content',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  503: 'Service Unavailable',
}

/** An RFC 9457 problem response. Never cached. */
export function problem(status: number, detail: string, extra: { errors?: Record<string, string[]>; headers?: Record<string, string> } = {}): Response {
  const body: Record<string, unknown> = { type: 'about:blank', title: TITLES[status] ?? 'Error', status, detail }
  if (extra.errors) body.errors = extra.errors
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/problem+json', 'cache-control': NO_STORE, ...extra.headers },
  })
}

export const invalid = (error: z.ZodError, prefix?: string): Response => {
  const fields = z.flattenError(error).fieldErrors as Record<string, string[]>
  const errors = prefix ? { [prefix]: Object.values(fields).flat().concat(z.flattenError(error).formErrors) } : fields
  return problem(400, 'The request is not valid.', { errors })
}

export const GENERIC_DETAIL = 'Something went wrong on our side. Please try again later.'

/**
 * The REST column of the error table (docs/architecture.md). Unknown errors are logged with the request id
 * and answered with a generic detail (TM-I-05).
 */
export function problemFromError(e: unknown, requestId: string, log: (e: unknown) => void): Response {
  // INVALID_INPUT is a malformed request value (a cursor that does not decode); other codes break a rule.
  if (e instanceof DomainError && e.code === 'INVALID_INPUT') return problem(400, 'The request is not valid.', { errors: e.field ? { [e.field]: ['Invalid value'] } : undefined })
  if (e instanceof DomainError) return problem(422, 'The request breaks a rule.', { errors: e.field ? { [e.field]: ['Invalid value'] } : undefined })
  if (e instanceof UnauthenticatedError) return problem(401, 'A valid bearer token is required.', { headers: { 'www-authenticate': 'Bearer' } })
  if (e instanceof ForbiddenError) return problem(403, 'Not allowed.')
  if (e instanceof NotFoundError) return problem(404, 'Not found.')
  if (e instanceof RateLimitedError) return problem(429, 'Too many attempts; wait a minute.', { headers: { 'retry-after': '60' } })
  if (e instanceof UpstreamUnavailableError) return problem(503, 'The timetable is unavailable right now.', { headers: { 'retry-after': '30' } })
  log(e)
  return problem(500, GENERIC_DETAIL, { headers: { 'x-request-id': requestId } })
}
