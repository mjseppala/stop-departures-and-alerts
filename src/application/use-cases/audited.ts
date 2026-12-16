import type { Actor } from '../../domain/actor'
import type { AuditLog } from '../ports'
import { authorize, type Action } from '../policy'

export const actorLabel = (actor: Actor): string => (actor.kind === 'user' ? actor.userId : 'anonymous')

/** authorize() that leaves an audit trace of every refusal (TM-R-01) before rethrowing it. */
export function authorizeAudited(audit: AuditLog, actor: Actor, action: Action, target?: string): void {
  try {
    authorize(actor, action)
  } catch (e) {
    audit.record({ action, outcome: 'denied', actor: actorLabel(actor), target })
    throw e
  }
}
