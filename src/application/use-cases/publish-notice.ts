import type { Actor } from '../../domain/actor'
import { checkNoticeDraft, type Notice, type NoticeDraft } from '../../domain/notice'
import type { AuditLog, Clock, IdGenerator, NoticeQueue, TimetableGateway } from '../ports'
import { authorizeUser } from '../policy'
import { authorizeAudited, actorLabel } from './audited'

/**
 * Operators only (TM-E-01). Checks the plausibility rules against the known lines, derives the id from the
 * idempotency key when one is given (a replay gives the same id), records the event and queues the notice.
 */
export const publishNotice =
  (deps: { timetable: TimetableGateway; queue: NoticeQueue; audit: AuditLog; clock: Clock; ids: IdGenerator }) =>
  async (actor: Actor, input: { draft: NoticeDraft; idempotencyKey?: string }): Promise<{ id: string }> => {
    authorizeAudited(deps.audit, actor, 'notice:publish')
    const user = authorizeUser(actor, 'notice:publish')
    const known = new Set((await deps.timetable.listRoutes()).map((r) => r.id))
    try {
      checkNoticeDraft(input.draft, known)
    } catch (e) {
      deps.audit.record({ action: 'notice:publish', outcome: 'failed', actor: actorLabel(actor) })
      throw e
    }
    const id = input.idempotencyKey ? deps.ids.idFor(`notice:${user.userId}`, input.idempotencyKey) : deps.ids.newId()
    const { routeIds, headline, description, severity, startsAt, endsAt } = input.draft
    const notice: Notice = {
      id,
      routeIds: [...routeIds],
      headline: headline.trim(),
      description,
      severity,
      startsAt,
      endsAt,
      publishedBy: user.userId,
      publishedAt: deps.clock.now(),
    }
    await deps.queue.enqueue(notice)
    deps.audit.record({ action: 'notice:publish', outcome: 'allowed', actor: user.userId, target: `notice:${id}` })
    return { id }
  }
