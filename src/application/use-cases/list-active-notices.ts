import type { Actor } from '../../domain/actor'
import type { Notice } from '../../domain/notice'
import type { RouteId } from '../../domain/timetable'
import type { Clock, NoticeRepository, Page } from '../ports'
import { authorize } from '../policy'

export const listActiveNotices =
  (deps: { notices: NoticeRepository; clock: Clock }) =>
  async (actor: Actor, input: { routeId?: RouteId; first: number; after?: string }): Promise<Page<Notice> & { retrievedAt: number }> => {
    authorize(actor, 'notice:read')
    const now = deps.clock.now()
    const page = await deps.notices.listActive(now, { routeId: input.routeId }, { first: input.first, after: input.after })
    return { ...page, retrievedAt: now }
  }
