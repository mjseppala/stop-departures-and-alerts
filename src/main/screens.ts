import 'server-only'
import { redirect } from 'next/navigation'
import { ANONYMOUS, type Actor } from '../domain/actor'
import { DomainError } from '../domain/errors'
import { ForbiddenError, NotFoundError, UnauthenticatedError, UpstreamUnavailableError } from '../application/errors'
import { LIMITS } from '../adapters/contracts/limits'
import { epochToHelsinkiLocal } from '../adapters/contracts/time'
import { Cursor, RouteId, StopId } from '../adapters/contracts/schemas'
import type { LineView, NoticeView, PageView, RouteView, SavedStopView, StopView } from '../adapters/contracts/view-models'
import { lineNamesOf, presentLine, presentNotice, presentPage, presentRoute, presentSavedStop, presentStop } from '../adapters/presenters/presenters'
import { getApp } from './composition-root'

/** What a per-request page renders: its view, or why there is none. */
export type Screen<T> = { kind: 'ok'; view: T } | { kind: 'not-found' } | { kind: 'unavailable' } | { kind: 'forbidden' }

/** A route param as text. Percent-decoded until stable (at most three times): see generateStaticParams in app/stops/[id]. */
export function paramText(raw: string): string {
  let text = raw
  for (let i = 0; i < 3 && text.includes('%'); i++) {
    try {
      text = decodeURIComponent(text)
    } catch {
      return text
    }
  }
  return text
}

const signInPath = (next: string) => `/sign-in?next=${encodeURIComponent(next)}`

/** The page column of the error table in docs/architecture.md. Anything unknown goes to error.tsx. */
async function screen<T>(fn: () => Promise<T>, next: string): Promise<Screen<T>> {
  try {
    return { kind: 'ok', view: await fn() }
  } catch (e) {
    if (e instanceof NotFoundError || e instanceof DomainError) return { kind: 'not-found' }
    if (e instanceof UpstreamUnavailableError) return { kind: 'unavailable' }
    if (e instanceof ForbiddenError) return { kind: 'forbidden' }
    if (e instanceof UnauthenticatedError) redirect(signInPath(next))
    throw e
  }
}

// --- Prerendered (ISR) screens: called inside 'use cache' in app/. Not found is null; failures throw, so
// a failed revalidation is not cached and the previous page keeps being served.

const orNull = async <T>(fn: () => Promise<T>): Promise<T | null> => {
  try {
    return await fn()
  } catch (e) {
    if (e instanceof NotFoundError) return null
    throw e
  }
}

export async function linesScreen(): Promise<LineView[]> {
  const { useCases } = await getApp()
  return (await useCases.listRoutes(ANONYMOUS)).map(presentLine)
}

export async function timetableIdsScreen(): Promise<{ routeIds: string[]; stopIds: string[] }> {
  const { useCases } = await getApp()
  return useCases.listTimetableIds(ANONYMOUS)
}

export async function routeScreen(id: string): Promise<RouteView | null> {
  const parsed = RouteId.safeParse(paramText(id))
  if (!parsed.success) return null
  const { useCases } = await getApp()
  return orNull(async () => presentRoute(await useCases.getRoute(ANONYMOUS, { id: parsed.data })))
}

export async function stopScreen(id: string): Promise<StopView | null> {
  const parsed = StopId.safeParse(paramText(id))
  if (!parsed.success) return null
  const { useCases } = await getApp()
  return orNull(async () => presentStop(await useCases.getStop(ANONYMOUS, { id: parsed.data })))
}

// --- Per-request screens.

export async function noticesScreen(actor: Actor, cursor: string | undefined): Promise<Screen<PageView<NoticeView> & { retrievedAtText: string }>> {
  const after = Cursor.safeParse(cursor)
  const { useCases } = await getApp()
  return screen(async () => {
    const [page, routes] = await Promise.all([
      useCases.listActiveNotices(actor, { first: LIMITS.pageDefault, after: after.success ? after.data : undefined }),
      useCases.listRoutes(actor),
    ])
    const names = lineNamesOf(routes)
    return { ...presentPage(page, (n) => presentNotice(n, names)), retrievedAtText: new Date(page.retrievedAt).toISOString() }
  }, '/notices')
}

export async function savedScreen(actor: Actor): Promise<Screen<SavedStopView[]>> {
  const { useCases } = await getApp()
  return screen(async () => (await useCases.listFavourites(actor)).map(presentSavedStop), '/saved')
}

/** For display only: the use case decides when the form is submitted. */
export async function operatorScreen(actor: Actor): Promise<Screen<{ lines: LineView[]; defaults: { startsAt: string; endsAt: string } }>> {
  if (actor.kind === 'anonymous') redirect(signInPath('/operator/notices'))
  if (actor.role !== 'operator') return { kind: 'forbidden' }
  const hour = 60 * 60 * 1000
  // Now, to the minute: a notice sent with the defaults is active at once, as the success message promises.
  const start = Math.floor(Date.now() / 60_000) * 60_000
  const defaults = { startsAt: epochToHelsinkiLocal(start), endsAt: epochToHelsinkiLocal(start + 4 * hour) }
  return screen(async () => ({ lines: (await (await getApp()).useCases.listRoutes(actor)).map(presentLine), defaults }), '/operator/notices')
}
