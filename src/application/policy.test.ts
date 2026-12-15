import { describe, expect, it, vi, afterEach } from 'vitest'
import { authorize, can, type Action } from './policy'
import { ANONYMOUS } from '../domain/actor'
import { ForbiddenError, UnauthenticatedError } from './errors'

const operator = { kind: 'user', userId: 'o', role: 'operator' } as const
const rider = { kind: 'user', userId: 'r', role: 'rider' } as const

describe('policy', () => {
  afterEach(() => vi.restoreAllMocks())

  it('TM-D-02: an unknown action is denied', () => {
    expect(can(operator, 'admin:everything' as Action)).toBe(false)
    expect(() => authorize(operator, 'admin:everything' as Action)).toThrow(ForbiddenError)
  })

  it('TM-D-02: a rule that throws denies instead of letting the request through', () => {
    // An actor whose fields throw when read makes every rule that inspects it throw.
    const hostile = new Proxy({} as typeof operator, {
      get() {
        throw new Error('boom')
      },
    })
    expect(can(hostile, 'notice:publish')).toBe(false)
    expect(can(hostile, 'favourite:read-own')).toBe(false)
  })

  it('TM-E-01: only an operator may publish; anonymous gets Unauthenticated, a rider Forbidden', () => {
    expect(can(operator, 'notice:publish')).toBe(true)
    expect(() => authorize(rider, 'notice:publish')).toThrow(ForbiddenError)
    expect(() => authorize(ANONYMOUS, 'notice:publish')).toThrow(UnauthenticatedError)
  })

  it('timetable and notices are public; favourites need a user', () => {
    expect(can(ANONYMOUS, 'timetable:read')).toBe(true)
    expect(can(ANONYMOUS, 'notice:read')).toBe(true)
    expect(can(ANONYMOUS, 'favourite:write-own')).toBe(false)
    expect(can(rider, 'favourite:write-own')).toBe(true)
  })
})
