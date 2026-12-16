import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { ForbiddenError, NotFoundError, RateLimitedError, UnauthenticatedError, UpstreamUnavailableError } from '../../application/errors'
import { DomainError } from '../../domain/errors'
import { GENERIC_DETAIL, invalid, problemFromError } from './problem'

const noLog = () => undefined

describe('problem responses', () => {
  it('TM-I-05: an unknown error is a 500 with a generic detail, no message or stack, logged on the server', async () => {
    const logged: unknown[] = []
    const res = problemFromError(new Error('connect ECONNREFUSED 10.0.0.5 secret=abc'), 'req-9', (e) => logged.push(e))
    expect(res.status).toBe(500)
    expect(res.headers.get('content-type')).toBe('application/problem+json')
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(res.headers.get('x-request-id')).toBe('req-9')
    const text = await res.text()
    expect(text).not.toMatch(/ECONNREFUSED|secret|at .*\.ts/)
    expect(JSON.parse(text)).toEqual({ type: 'about:blank', title: 'Internal Server Error', status: 500, detail: GENERIC_DETAIL })
    expect(logged).toHaveLength(1)
  })

  it('TM-I-05: a validation failure is a 400 with errors by field', async () => {
    const r = z.object({ limit: z.number().max(50), name: z.string().min(2) }).safeParse({ limit: 99, name: 'x' })
    const res = invalid(r.error!)
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(Object.keys(body.errors).sort()).toEqual(['limit', 'name'])
  })

  it('maps each expected error to its status', async () => {
    const status = (e: Error) => problemFromError(e, 'r', noLog).status
    expect(status(new DomainError('INVALID_NOTICE', 'endsAt'))).toBe(422)
    expect(status(new DomainError('INVALID_INPUT', 'after'))).toBe(400)
    expect(status(new UnauthenticatedError())).toBe(401)
    expect(status(new ForbiddenError())).toBe(403)
    expect(status(new NotFoundError('stop'))).toBe(404)
    expect(status(new UpstreamUnavailableError('timeout'))).toBe(503)
    const limited = problemFromError(new RateLimitedError(), 'r', noLog)
    expect([limited.status, limited.headers.get('retry-after')]).toEqual([429, '60'])
    expect(await problemFromError(new DomainError('INVALID_NOTICE', 'endsAt'), 'r', noLog).json()).toMatchObject({ errors: { endsAt: ['Invalid value'] } })
  })
})
