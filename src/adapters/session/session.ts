import { SignJWT, jwtVerify } from 'jose'
import { z } from 'zod'
import { ANONYMOUS, type Actor, type Role } from '../../domain/actor'

export const SESSION_COOKIE = 'sda_session'
export const SESSION_TTL_SECONDS = 8 * 60 * 60

/** Cookie attributes of the session (TM-S-01, TM-E-02). */
export const sessionCookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  path: '/',
  maxAge: SESSION_TTL_SECONDS,
} as const

const Claims = z.object({ sub: z.string().min(1).max(64), role: z.enum(['rider', 'operator']) })

export interface SessionCodec {
  sign(user: { userId: string; role: Role }): Promise<string>
  /** Any failure (bad signature, expired, wrong algorithm, odd claims) gives the anonymous actor. */
  verify(token: string | undefined | null): Promise<Actor>
}

/** HS256 token with the user id and role only; the key is the per-run secret (hex, at least 32 bytes). */
export function createSessionCodec(secretHex: string, now: () => number = Date.now): SessionCodec {
  const key = Buffer.from(secretHex, 'hex')
  if (key.length < 32) throw new Error('session secret must be at least 32 bytes')
  return {
    async sign(user) {
      const iat = Math.floor(now() / 1000)
      return new SignJWT({ role: user.role })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(user.userId)
        .setIssuedAt(iat)
        .setExpirationTime(iat + SESSION_TTL_SECONDS)
        .sign(key)
    },
    async verify(token) {
      if (!token || token.length > 2048) return ANONYMOUS
      try {
        const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'], currentDate: new Date(now()) })
        const claims = Claims.parse(payload)
        return { kind: 'user', userId: claims.sub, role: claims.role }
      } catch {
        return ANONYMOUS
      }
    },
  }
}

/** The token from `Authorization: Bearer <token>`, or null. REST accepts only this form (TM-E-02). */
export function bearerToken(header: string | null): string | null {
  const m = header?.match(/^Bearer ([A-Za-z0-9._~+/=-]{1,2048})$/)
  return m?.[1] ?? null
}
