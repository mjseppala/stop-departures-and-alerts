import { z } from 'zod'
import 'zod-openapi'
import { LIMITS } from './limits'
import { helsinkiLocalToEpoch } from './time'

/** Feed-scoped GTFS id, for example HSL:1020444. */
const feedId = (what: string) =>
  z
    .string()
    .regex(/^[A-Za-z0-9]{1,16}:[A-Za-z0-9_.-]{1,64}$/, { error: `Not a valid ${what} id` })
    .meta({ description: `Feed-scoped ${what} id`, example: what === 'stop' ? 'HSL:1020444' : 'HSL:1004' })

export const StopId = feedId('stop')
export const RouteId = feedId('route')

export const Limit = z.coerce.number().int().min(1).max(LIMITS.pageMax).default(LIMITS.pageDefault).meta({ description: `Page size, 1 to ${LIMITS.pageMax}` })
export const Cursor = z
  .string()
  .min(1)
  .max(LIMITS.cursorMax)
  .regex(/^[\x21-\x7e]+$/, { error: 'Not a valid cursor' })
  .optional()
  .meta({ description: 'Opaque cursor from nextCursor of the previous page' })

export const SearchStopsInput = z.strictObject({
  name: z.string().trim().min(LIMITS.searchMin).max(LIMITS.searchMax).meta({ description: 'Part of the stop name' }),
  limit: Limit,
  cursor: Cursor,
})

export const StopIdInput = z.strictObject({ stopId: StopId })
export const RouteIdInput = z.strictObject({ routeId: RouteId })

export const NoticesQuery = z.strictObject({
  route: RouteId.optional(),
  limit: Limit,
  cursor: Cursor,
})

export const Severity = z.enum(['INFO', 'WARNING', 'SEVERE'])

/** POST /api/v1/notices body. Times are RFC 3339 with an offset. */
export const NoticeDraftBody = z.strictObject({
  routeIds: z.array(RouteId).min(1).max(LIMITS.routesMax),
  headline: z.string().trim().min(1).max(LIMITS.headlineMax),
  description: z.string().max(LIMITS.descriptionMax).default(''),
  severity: Severity,
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }),
})

const localDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, { error: 'Enter a date and time' })
  .transform((s, ctx) => {
    const t = helsinkiLocalToEpoch(s)
    if (t === null) {
      ctx.addIssue({ code: 'custom', message: 'Enter a date and time' })
      return z.NEVER
    }
    return t
  })

/** The operator form: the same limits, start and end as datetime-local in Europe/Helsinki. */
export const NoticeForm = z.strictObject({
  routeIds: z.array(RouteId, { error: 'Choose at least one line' }).min(1, { error: 'Choose at least one line' }).max(LIMITS.routesMax),
  headline: z.string().trim().min(1, { error: 'Enter a headline' }).max(LIMITS.headlineMax, { error: `At most ${LIMITS.headlineMax} characters` }),
  description: z.string().max(LIMITS.descriptionMax, { error: `At most ${LIMITS.descriptionMax} characters` }),
  severity: Severity,
  startsAt: localDateTime,
  endsAt: localDateTime,
})

export const SignInInput = z.strictObject({
  username: z.string().trim().min(1, { error: 'Enter your name' }).max(LIMITS.usernameMax),
  password: z.string().min(1, { error: 'Enter your password' }).max(LIMITS.passwordMax),
})

export const IdempotencyKey = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,100}$/, { error: 'Idempotency-Key must be 1 to 100 characters of A-Z, a-z, 0-9, _ and -' })

/** A same-site relative path to return to after signing in; anything else falls back to "/". */
export function safeNextPath(raw: unknown): string {
  if (typeof raw !== 'string' || raw.length > 200) return '/'
  if (!/^\/(?![/\\])[A-Za-z0-9\-._~/%?=&:]*$/.test(raw)) return '/'
  return raw
}

export const NoticeId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, { error: 'Not a valid notice id' }).meta({ description: 'Notice id' })

export const TokenRequest = SignInInput
