import { describe, expect, it } from 'vitest'
import { ForbiddenError, UnauthenticatedError } from '../../application/errors'
import { DomainError } from '../../domain/errors'
import { formValues, GENERIC_FORM_ERROR, keepValues, runAction } from './form-state'

describe('Server Action mapping', () => {
  it('maps expected errors to form states and Unauthenticated to the sign-in redirect', async () => {
    const fail = (e: Error) => runAction(() => Promise.reject(e), { headline: 'x' }, () => undefined)
    expect(await fail(new UnauthenticatedError())).toEqual({ kind: 'sign-in' })
    expect(await fail(new ForbiddenError())).toMatchObject({ kind: 'state', state: { message: 'You are not allowed to do this.', values: { headline: 'x' } } })
    expect(await fail(new DomainError('INVALID_NOTICE', 'endsAt'))).toMatchObject({ state: { fieldErrors: { endsAt: ['This value is not accepted.'] } } })
  })

  it('TM-I-05: an unknown error gives the generic text and is logged', async () => {
    const logged: unknown[] = []
    const out = await runAction(() => Promise.reject(new Error('table sda-x not found')), {}, (e) => logged.push(e))
    expect(out).toMatchObject({ state: { message: GENERIC_FORM_ERROR } })
    expect(JSON.stringify(out)).not.toContain('sda-x')
    expect(logged).toHaveLength(1)
  })

  it('reads FormData without action fields, lists as arrays, and never keeps a password', () => {
    const fd = new FormData()
    fd.append('$ACTION_ID_abc', '')
    fd.append('routeIds', 'HSL:1004')
    fd.append('routeIds', 'HSL:1009')
    fd.append('username', 'rider-a')
    fd.append('password', 'pw')
    const v = formValues(fd, ['routeIds', 'other'])
    expect(v).toEqual({ routeIds: ['HSL:1004', 'HSL:1009'], other: [], username: 'rider-a', password: 'pw' })
    expect(keepValues(v)).not.toHaveProperty('password')
  })
})
