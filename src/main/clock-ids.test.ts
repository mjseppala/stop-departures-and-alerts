import { describe, expect, it } from 'vitest'
import { createClock, ids } from './clock-ids'

describe('clock and ids', () => {
  it('DEMO_NOW freezes the clock', () => {
    expect(createClock('2026-12-15T10:00:00+02:00').now()).toBe(Date.UTC(2026, 11, 15, 8))
  })

  it('the same scope and key give the same id; another scope or key does not', () => {
    expect(ids.idFor('notice:operator', 'k1')).toBe(ids.idFor('notice:operator', 'k1'))
    expect(ids.idFor('notice:operator', 'k1')).not.toBe(ids.idFor('notice:other', 'k1'))
    expect(ids.idFor('notice:operator', 'k1')).not.toBe(ids.idFor('notice:operator', 'k2'))
    expect(ids.newId()).not.toBe(ids.newId())
  })
})
