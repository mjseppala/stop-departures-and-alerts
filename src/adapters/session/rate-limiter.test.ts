import { describe, expect, it } from 'vitest'
import { createMemoryRateLimiter } from './rate-limiter'

describe('memory rate limiter', () => {
  it('TM-S-02: refuses a key past its limit within the window, and allows it again after', () => {
    let t = 0
    const rl = createMemoryRateLimiter({ limit: 2, windowMs: 1000, now: () => t })
    expect([rl.take('a'), rl.take('a'), rl.take('a')]).toEqual([true, true, false])
    t = 1000
    expect(rl.take('a')).toBe(true)
  })

  it('TM-D-02: when full, a new key evicts the oldest window under budget instead of refusing everyone', () => {
    const rl = createMemoryRateLimiter({ limit: 2, windowMs: 60_000, now: () => 0, maxKeys: 3 })
    for (const k of ['k1', 'k2', 'k3', 'k4', 'k5']) expect(rl.take(k)).toBe(true)
    expect(rl.take('fresh')).toBe(true)
  })

  it('TM-S-02: a throttled window is never evicted early, so flooding new keys cannot reset it', () => {
    const rl = createMemoryRateLimiter({ limit: 1, windowMs: 60_000, now: () => 0, maxKeys: 2 })
    expect(rl.take('victim')).toBe(true)
    expect(rl.take('victim')).toBe(false)
    expect(rl.take('other')).toBe(true)
    expect(rl.take('other')).toBe(false)
    expect(rl.take('flood')).toBe(false) // all windows throttled: fail closed
    expect(rl.take('victim')).toBe(false)
  })
})
