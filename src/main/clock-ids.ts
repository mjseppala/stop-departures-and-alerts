import { createHash, randomUUID } from 'node:crypto'
import type { Clock, IdGenerator } from '../application/ports'

/** DEMO_NOW freezes the clock, as the upstream timetable service does with the same variable. */
export function createClock(demoNow?: string): Clock {
  if (!demoNow) return { now: () => Date.now() }
  const fixed = Date.parse(demoNow)
  return { now: () => fixed }
}

/** Random ids, and stable UUID-shaped ids derived from (scope, idempotency key). */
export const ids: IdGenerator = {
  newId: () => randomUUID(),
  idFor(scope, key) {
    const h = createHash('sha256').update(scope).update('\0').update(key).digest('hex')
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`
  },
}
