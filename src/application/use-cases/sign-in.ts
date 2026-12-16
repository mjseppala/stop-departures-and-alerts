import type { Role } from '../../domain/actor'
import type { AuditLog, CredentialVerifier, RateLimiter } from '../ports'
import { RateLimitedError, UnauthenticatedError } from '../errors'

/**
 * Checks a name and password (TM-S-02). Unknown name and wrong password fail alike; each name and each
 * client key has its own budget. It needs no policy rule: proving who you are is the step before one.
 */
export const signIn =
  (deps: { credentials: CredentialVerifier; limiter: RateLimiter; audit: AuditLog }) =>
  async (input: { username: string; password: string; clientKey: string }): Promise<{ userId: string; role: Role }> => {
    const target = `user:${input.username}`
    // The client's budget first: a throttled client spends no per-name budget and adds no per-name entries.
    const allowed = deps.limiter.take(`client:${input.clientKey}`) && deps.limiter.take(`name:${input.username}`)
    if (!allowed) {
      deps.audit.record({ action: 'session:sign-in', outcome: 'denied', actor: 'anonymous', target })
      throw new RateLimitedError()
    }
    const user = await deps.credentials.verify(input.username, input.password)
    if (!user) {
      deps.audit.record({ action: 'session:sign-in', outcome: 'failed', actor: 'anonymous', target })
      throw new UnauthenticatedError()
    }
    deps.audit.record({ action: 'session:sign-in', outcome: 'allowed', actor: user.userId, target })
    return user
  }
