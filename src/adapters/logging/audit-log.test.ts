import { describe, expect, it } from 'vitest'
import { createAuditLog, logServerError, redact, writeLogLine } from './audit-log'

const capture = () => {
  const lines: string[] = []
  return { lines, write: (l: string) => void lines.push(l) }
}

describe('audit log', () => {
  it('TM-R-01: one line per event with time, requestId, action, outcome, actor and target', () => {
    const out = capture()
    const log = createAuditLog({ requestId: 'req-1', now: () => Date.UTC(2026, 11, 15, 8), write: out.write })
    log.record({ action: 'notice:publish', outcome: 'allowed', actor: 'operator', target: 'notice:abc' })
    log.record({ action: 'notice:publish', outcome: 'denied', actor: 'rider-a' })
    expect(out.lines).toHaveLength(2)
    expect(JSON.parse(out.lines[0]!)).toEqual({
      type: 'audit',
      time: '2026-12-15T08:00:00.000Z',
      requestId: 'req-1',
      action: 'notice:publish',
      outcome: 'allowed',
      actor: 'operator',
      target: 'notice:abc',
    })
    expect(JSON.parse(out.lines[1]!)).toMatchObject({ outcome: 'denied', actor: 'rider-a', target: null })
  })

  it('TM-R-01: a refusal is recorded as its own event', () => {
    const out = capture()
    createAuditLog({ requestId: 'r', write: out.write }).record({ action: 'favourite:write-own', outcome: 'denied', actor: 'anonymous', target: 'stop:HSL:1' })
    expect(out.lines.map((l) => JSON.parse(l).outcome)).toEqual(['denied'])
  })

  it('TM-R-01: cookie, authorization, password and token values are redacted at any depth', () => {
    const out = capture()
    writeLogLine({ headers: { cookie: 'sda_session=abc', Authorization: 'Bearer xyz' }, body: { password: 'hunter2', nested: { accessToken: 't' } }, ok: 'kept' }, out.write)
    const line = out.lines[0]!
    expect(line).not.toMatch(/abc|xyz|hunter2|"t"/)
    expect(JSON.parse(line)).toEqual({
      headers: { cookie: '[redacted]', Authorization: '[redacted]' },
      body: { password: '[redacted]', nested: { accessToken: '[redacted]' } },
      ok: 'kept',
    })
  })

  it('TM-R-01: CR and LF in input stay inside one JSON string (no forged second entry)', () => {
    const out = capture()
    createAuditLog({ requestId: 'r', write: out.write }).record({ action: 'session:sign-in', outcome: 'failed', actor: 'anonymous', target: 'user:x\r\n{"type":"audit","outcome":"allowed"}' })
    expect(out.lines).toHaveLength(1)
    expect(out.lines[0]).not.toMatch(/[\r\n]/)
    expect(JSON.parse(out.lines[0]!).target).toBe('user:x\r\n{"type":"audit","outcome":"allowed"}')
  })

  it('cuts very long strings', () => {
    expect((redact('x'.repeat(2000)) as string).length).toBeLessThan(600)
  })

  it('logs an unexpected error with its stack on one line', () => {
    const out = capture()
    logServerError('r', 'test', new Error('db password=1'), out.write)
    expect(out.lines).toHaveLength(1)
    expect(JSON.parse(out.lines[0]!).error.stack).toContain('Error: db password=1')
  })
})
