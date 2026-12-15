import { describe, expect, it } from 'vitest'
import { SignJWT } from 'jose'
import { bearerToken, createSessionCodec, SESSION_TTL_SECONDS } from './session'
import { createDemoCredentials } from './credentials'
import { createMemoryRateLimiter } from './rate-limiter'

const KEY = 'a'.repeat(64)
const OTHER = 'b'.repeat(64)

describe('session token', () => {
  it('round-trips the user id and role', async () => {
    const codec = createSessionCodec(KEY)
    const token = await codec.sign({ userId: 'rider-a', role: 'rider' })
    expect(await codec.verify(token)).toEqual({ kind: 'user', userId: 'rider-a', role: 'rider' })
  })

  it('TM-S-01: a tampered token is rejected', async () => {
    const codec = createSessionCodec(KEY)
    const token = await codec.sign({ userId: 'rider-a', role: 'rider' })
    const [h, p, s] = token.split('.') as [string, string, string]
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, 'base64url').toString()), role: 'operator' })).toString('base64url')
    expect(await codec.verify(`${h}.${forged}.${s}`)).toEqual({ kind: 'anonymous' })
    expect(await codec.verify(`${h}.${p}.${s.slice(0, -2)}xx`)).toEqual({ kind: 'anonymous' })
  })

  it('TM-S-01: an expired token is rejected', async () => {
    let t = Date.UTC(2026, 11, 15)
    const codec = createSessionCodec(KEY, () => t)
    const token = await codec.sign({ userId: 'rider-a', role: 'rider' })
    t += (SESSION_TTL_SECONDS + 1) * 1000
    expect(await codec.verify(token)).toEqual({ kind: 'anonymous' })
  })

  it('TM-S-01: a token signed with another key, an unsigned token or garbage is rejected', async () => {
    const other = await createSessionCodec(OTHER).sign({ userId: 'operator', role: 'operator' })
    const codec = createSessionCodec(KEY)
    expect(await codec.verify(other)).toEqual({ kind: 'anonymous' })
    const none = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from('{"sub":"operator","role":"operator"}').toString('base64url')}.`
    expect(await codec.verify(none)).toEqual({ kind: 'anonymous' })
    expect(await codec.verify('not-a-token')).toEqual({ kind: 'anonymous' })
    expect(await codec.verify(undefined)).toEqual({ kind: 'anonymous' })
  })

  it('TM-S-01: a validly signed token with an unknown role is rejected', async () => {
    const bad = await new SignJWT({ role: 'admin' }).setProtectedHeader({ alg: 'HS256' }).setSubject('x').setIssuedAt().setExpirationTime('1h').sign(Buffer.from(KEY, 'hex'))
    expect(await createSessionCodec(KEY).verify(bad)).toEqual({ kind: 'anonymous' })
  })

  it('refuses a short key', () => {
    expect(() => createSessionCodec('ab'.repeat(16 - 1))).toThrow()
  })

  it('reads only a well-formed bearer header', () => {
    expect(bearerToken('Bearer abc.def.ghi')).toBe('abc.def.ghi')
    expect(bearerToken('bearer abc')).toBeNull()
    expect(bearerToken('Basic abc')).toBeNull()
    expect(bearerToken(null)).toBeNull()
  })
})

describe('demo credentials', () => {
  it('TM-S-02: verifies the right password and gives null for a wrong password and an unknown name alike', async () => {
    const creds = createDemoCredentials('rider-a:rider:pw-a,operator:operator:pw-o')
    expect(await creds.verify('rider-a', 'pw-a')).toEqual({ userId: 'rider-a', role: 'rider' })
    expect(await creds.verify('operator', 'pw-o')).toEqual({ userId: 'operator', role: 'operator' })
    expect(await creds.verify('rider-a', 'pw-o')).toBeNull()
    expect(await creds.verify('nobody', 'pw-a')).toBeNull()
  })

  it('keeps no plaintext password', () => {
    const creds = createDemoCredentials('rider-a:rider:very-secret-pw')
    expect(JSON.stringify(creds)).not.toContain('very-secret-pw')
  })

  it('refuses a malformed specification', () => {
    expect(() => createDemoCredentials('rider-a:admin:x')).toThrow(/name:role:password/)
    expect(() => createDemoCredentials('rider-a:rider')).toThrow()
  })
})

describe('memory rate limiter', () => {
  it('TM-S-02: allows the limit per key and window, then refuses until the window ends', () => {
    let t = 0
    const rl = createMemoryRateLimiter({ limit: 2, windowMs: 1000, now: () => t })
    expect([rl.take('a'), rl.take('a'), rl.take('a'), rl.take('b')]).toEqual([true, true, false, true])
    t = 1000
    expect(rl.take('a')).toBe(true)
  })
})
