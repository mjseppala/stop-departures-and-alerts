import type { RateLimiter } from '../../application/ports'

/**
 * Fixed-window counter per key.
 * shortcut: per container and lost on restart; the AWS design adds the edge rate rule in infra/modules/edge
 * Trade-off when full: failing closed beats letting a flood reset throttled windows; reaching it takes
 * maxKeys clients that have each spent their own budget within one window (threat model, section 9).
 */
export function createMemoryRateLimiter(opts: { limit: number; windowMs: number; now?: () => number; maxKeys?: number }): RateLimiter {
  const now = opts.now ?? Date.now
  const maxKeys = opts.maxKeys ?? 10_000
  const windows = new Map<string, { count: number; resetAt: number }>()
  return {
    take(key) {
      const t = now()
      let w = windows.get(key)
      if (!w || w.resetAt <= t) {
        if (windows.size >= maxKeys) for (const [k, v] of windows) if (v.resetAt <= t) windows.delete(k)
        if (windows.size >= maxKeys) {
          // Still full: evict the oldest window that is under its budget (Map keeps insertion order).
          // A throttled window is never evicted before it resets; if all are throttled, fail closed.
          let evicted = false
          for (const [k, v] of windows) {
            if (v.count < opts.limit) {
              windows.delete(k)
              evicted = true
              break
            }
          }
          if (!evicted) return false
        }
        w = { count: 0, resetAt: t + opts.windowMs }
        windows.set(key, w)
      }
      w.count += 1
      return w.count <= opts.limit
    },
  }
}
