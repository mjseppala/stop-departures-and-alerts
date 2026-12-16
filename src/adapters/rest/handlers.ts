import { createHash, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import type { Actor } from '../../domain/actor'
import type { UseCases } from '../../application/use-cases'
import { UnauthenticatedError } from '../../application/errors'
import { LIMITS } from '../contracts/limits'
import { IdempotencyKey, NoticeDraftBody, NoticeId, NoticesQuery, SearchStopsInput, StopId, TokenRequest } from '../contracts/schemas'
import { lineNamesOf, presentBoard, presentNotice, presentPage, presentSavedStop, presentStop, presentStopSummary } from '../presenters/presenters'
import { DATA_CREDIT } from '../presenters/attribution'
import { bearerToken, SESSION_TTL_SECONDS, type SessionCodec } from '../session/session'
import { json, noContent, queryOf, readJson } from './http'
import { invalid, NO_STORE, PRIVATE, problem, problemFromError, PUBLIC_TIMETABLE } from './problem'

/** What one REST request needs. Built per request by the shell; handlers never read cookies (TM-E-02). */
export interface RestDeps {
  useCases: UseCases
  session: SessionCodec
  revalidateSecret: string
  revalidateTimetable: () => void
  clientKey: string
  requestId: string
  log: (error: unknown) => void
  now: () => number
}

export type Handler = (deps: RestDeps, req: Request, params: Record<string, string>) => Promise<Response>

/** Every handler runs inside this: one error mapping, one place (TM-I-05). */
export const handle =
  (fn: Handler): Handler =>
  async (deps, req, params) => {
    try {
      return await fn(deps, req, params)
    } catch (e) {
      return problemFromError(e, deps.requestId, deps.log)
    }
  }

const meta = (retrievedAt: number) => ({ attribution: DATA_CREDIT, retrievedAt: new Date(retrievedAt).toISOString() })

/** The bearer token's actor. A cookie is never consulted here, so a cross-site form cannot write (TM-E-02). */
const bearerActor = (deps: RestDeps, req: Request): Promise<Actor> => deps.session.verify(bearerToken(req.headers.get('authorization')))

const stopParam = (params: Record<string, string>, name = 'id') => StopId.safeParse(params[name])

export const searchStops = handle(async (deps, req) => {
  const q = SearchStopsInput.safeParse(queryOf(req))
  if (!q.success) return invalid(q.error)
  const page = await deps.useCases.searchStops({ kind: 'anonymous' }, { name: q.data.name, first: q.data.limit, after: q.data.cursor })
  return json({ data: presentPage(page, presentStopSummary), meta: meta(deps.now()) }, { cacheControl: PUBLIC_TIMETABLE })
})

export const getStop = handle(async (deps, _req, params) => {
  const id = stopParam(params)
  if (!id.success) return invalid(id.error, 'id')
  const stop = await deps.useCases.getStop({ kind: 'anonymous' }, { id: id.data })
  return json({ data: presentStop(stop), meta: meta(deps.now()) }, { cacheControl: PUBLIC_TIMETABLE })
})

export const getDepartures = handle(async (deps, _req, params) => {
  const id = stopParam(params)
  if (!id.success) return invalid(id.error, 'id')
  const board = await deps.useCases.getDepartures({ kind: 'anonymous' }, { stopId: id.data, count: LIMITS.departuresDefault })
  return json({ data: presentBoard(board), meta: meta(board.retrievedAt) }, { cacheControl: PUBLIC_TIMETABLE })
})

export const listNotices = handle(async (deps, req) => {
  const q = NoticesQuery.safeParse(queryOf(req))
  if (!q.success) return invalid(q.error)
  const [page, routes] = await Promise.all([
    deps.useCases.listActiveNotices({ kind: 'anonymous' }, { routeId: q.data.route, first: q.data.limit, after: q.data.cursor }),
    deps.useCases.listRoutes({ kind: 'anonymous' }),
  ])
  const names = lineNamesOf(routes)
  return json({ data: presentPage(page, (n) => presentNotice(n, names)), meta: meta(page.retrievedAt) }, { cacheControl: PUBLIC_TIMETABLE })
})

export const getNotice = handle(async (deps, _req, params) => {
  const id = NoticeId.safeParse(params.id)
  if (!id.success) return invalid(id.error, 'id')
  const [notice, routes] = await Promise.all([deps.useCases.getNotice({ kind: 'anonymous' }, { id: id.data }), deps.useCases.listRoutes({ kind: 'anonymous' })])
  return json({ data: presentNotice(notice, lineNamesOf(routes)), meta: meta(deps.now()) }, { cacheControl: PUBLIC_TIMETABLE })
})

/** 202: the notice is queued; the function writes it within seconds. A replayed key gives the same id. */
export const publishNotice = handle(async (deps, req) => {
  const actor = await bearerActor(deps, req)
  const key = IdempotencyKey.safeParse(req.headers.get('idempotency-key') ?? undefined)
  if (!key.success) return problem(400, 'The Idempotency-Key header is required.', { errors: { 'Idempotency-Key': z.flattenError(key.error).formErrors } })
  const body = await readJson(req)
  if (!body.ok) return body.response
  const draft = NoticeDraftBody.safeParse(body.value)
  if (!draft.success) return invalid(draft.error)
  const { startsAt, endsAt, ...rest } = draft.data
  const { id } = await deps.useCases.publishNotice(actor, {
    draft: { ...rest, startsAt: Date.parse(startsAt), endsAt: Date.parse(endsAt) },
    idempotencyKey: key.data,
  })
  return json({ id, status: 'queued' }, { status: 202, cacheControl: PRIVATE, headers: { location: `/api/v1/notices/${encodeURIComponent(id)}` } })
})

export const createToken = handle(async (deps, req) => {
  const body = await readJson(req)
  if (!body.ok) return body.response
  const creds = TokenRequest.safeParse(body.value)
  if (!creds.success) return invalid(creds.error)
  const user = await deps.useCases.signIn({ ...creds.data, clientKey: deps.clientKey }).catch((e: unknown) => {
    // One answer for an unknown name and a wrong password (TM-S-02).
    if (e instanceof UnauthenticatedError) return null
    throw e
  })
  if (!user) return problem(401, 'The name or password is wrong.')
  const token = await deps.session.sign(user)
  return json({ token, tokenType: 'Bearer', expiresIn: SESSION_TTL_SECONDS }, { cacheControl: NO_STORE })
})

export const listFavourites = handle(async (deps, req) => {
  const saved = await deps.useCases.listFavourites(await bearerActor(deps, req))
  return json({ data: saved.map(presentSavedStop) }, { cacheControl: PRIVATE })
})

export const putFavourite = handle(async (deps, req, params) => {
  const actor = await bearerActor(deps, req)
  const id = stopParam(params, 'stopId')
  if (!id.success) return invalid(id.error, 'stopId')
  await deps.useCases.addFavourite(actor, { stopId: id.data })
  return noContent(PRIVATE)
})

export const deleteFavourite = handle(async (deps, req, params) => {
  const actor = await bearerActor(deps, req)
  const id = stopParam(params, 'stopId')
  if (!id.success) return invalid(id.error, 'stopId')
  await deps.useCases.removeFavourite(actor, { stopId: id.data })
  return noContent(PRIVATE)
})

const digest = (s: string) => createHash('sha256').update(s).digest()

/** On-demand ISR from outside: a shared secret, compared in constant time, then revalidateTag('timetable', 'max'). */
export const revalidate = handle(async (deps, req) => {
  const given = bearerToken(req.headers.get('authorization')) ?? ''
  if (!deps.revalidateSecret || !timingSafeEqual(digest(given), digest(deps.revalidateSecret))) {
    return problem(401, 'A valid bearer token is required.', { headers: { 'www-authenticate': 'Bearer' } })
  }
  deps.revalidateTimetable()
  return json({ revalidated: true, tag: 'timetable' }, { cacheControl: NO_STORE })
})
