import { describe, expect, it } from 'vitest'
import { RateLimitedError, UnauthenticatedError } from '../errors'
import type { CredentialVerifier, RateLimiter } from '../ports'
import { signIn } from './sign-in'
import { fakeAudit } from './test-fakes'

const credentials: CredentialVerifier = {
  verify: async (u, p) => (u === 'rider-a' && p === 'right' ? { userId: 'rider-a', role: 'rider' } : null),
}
const budget = (n: number): RateLimiter & { keys: string[] } => {
  const used = new Map<string, number>()
  const keys: string[] = []
  return {
    keys,
    take: (k) => {
      keys.push(k)
      used.set(k, (used.get(k) ?? 0) + 1)
      return (used.get(k) ?? 0) <= n
    },
  }
}

describe('signIn', () => {
  it('returns the user and records one allowed event', async () => {
    const audit = fakeAudit()
    const user = await signIn({ credentials, limiter: budget(5), audit })({ username: 'rider-a', password: 'right', clientKey: '1.2.3.4' })
    expect(user).toEqual({ userId: 'rider-a', role: 'rider' })
    expect(audit.events).toEqual([{ action: 'session:sign-in', outcome: 'allowed', actor: 'rider-a', target: 'user:rider-a' }])
  })

  it('TM-S-02: unknown user and wrong password fail with the same error and are audited', async () => {
    const audit = fakeAudit()
    const run = signIn({ credentials, limiter: budget(5), audit })
    const a = await run({ username: 'nobody', password: 'right', clientKey: 'c' }).catch((e: unknown) => e)
    const b = await run({ username: 'rider-a', password: 'wrong', clientKey: 'c' }).catch((e: unknown) => e)
    expect(a).toBeInstanceOf(UnauthenticatedError)
    expect(b).toBeInstanceOf(UnauthenticatedError)
    expect((a as Error).message).toBe((b as Error).message)
    expect(audit.events.map((e) => e.outcome)).toEqual(['failed', 'failed'])
  })

  it('TM-S-02: the limit applies per name and per client key, even with the right password', async () => {
    const audit = fakeAudit()
    const limiter = budget(2)
    const run = signIn({ credentials, limiter, audit })
    await run({ username: 'rider-a', password: 'x', clientKey: 'c1' }).catch(() => undefined)
    await run({ username: 'rider-a', password: 'x', clientKey: 'c2' }).catch(() => undefined)
    await expect(run({ username: 'rider-a', password: 'right', clientKey: 'c3' })).rejects.toBeInstanceOf(RateLimitedError)
    // A new name from a client that has spent its budget is refused too.
    await run({ username: 'n1', password: 'x', clientKey: 'c9' }).catch(() => undefined)
    await run({ username: 'n2', password: 'x', clientKey: 'c9' }).catch(() => undefined)
    await expect(run({ username: 'rider-a2', password: 'x', clientKey: 'c9' })).rejects.toBeInstanceOf(RateLimitedError)
    expect(limiter.keys).toContain('name:rider-a')
    expect(limiter.keys).toContain('client:c9')
    expect(audit.events.filter((e) => e.outcome === 'denied')).toHaveLength(2)
  })
})
