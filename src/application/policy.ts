import type { Actor } from '../domain/actor'
import { ForbiddenError, UnauthenticatedError } from './errors'

/** Every action the application knows. Anything not listed here is denied. */
export type Action = 'timetable:read' | 'notice:read' | 'favourite:read-own' | 'favourite:write-own' | 'notice:publish'

const RULES: Record<Action, (a: Actor) => boolean> = {
  'timetable:read': () => true,
  'notice:read': () => true,
  'favourite:read-own': (a) => a.kind === 'user',
  'favourite:write-own': (a) => a.kind === 'user',
  'notice:publish': (a) => a.kind === 'user' && a.role === 'operator',
}

/** The one policy layer (TM-E-01). Deny by default; any exception inside a rule is a denial (TM-D-02). */
export function can(actor: Actor, action: Action): boolean {
  try {
    const rule = RULES[action]
    return rule ? rule(actor) === true : false
  } catch {
    return false
  }
}

/** Throws UnauthenticatedError for anonymous callers and ForbiddenError for signed-in callers without the right. */
export function authorize(actor: Actor, action: Action): void {
  if (can(actor, action)) return
  throw actor.kind === 'anonymous' ? new UnauthenticatedError() : new ForbiddenError()
}

/** For actions on the caller's own data: authorizes, then returns the signed-in user. */
export function authorizeUser(actor: Actor, action: Action): Extract<Actor, { kind: 'user' }> {
  authorize(actor, action)
  if (actor.kind !== 'user') throw new UnauthenticatedError()
  return actor
}
