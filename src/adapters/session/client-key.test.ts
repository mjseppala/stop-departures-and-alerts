import { describe, expect, it } from 'vitest'
import { clientKeyFrom, DIRECT_CLIENT } from './client-key'

describe('client key for the sign-in limit', () => {
  it('TM-S-02: a forged X-Forwarded-For does not change the rate-limit key', () => {
    // No trusted proxy (local, CI): the header is ignored whatever it says.
    expect(clientKeyFrom('203.0.113.9', 0)).toBe(DIRECT_CLIENT)
    expect(clientKeyFrom('198.51.100.1, 203.0.113.9', 0)).toBe(DIRECT_CLIENT)
    // Behind CloudFront and the load balancer (2 hops): only the entry CloudFront appended counts.
    const viewer = '192.0.2.10'
    const cloudFront = '10.0.0.7'
    expect(clientKeyFrom(`${viewer}, ${cloudFront}`, 2)).toBe(viewer)
    expect(clientKeyFrom(`198.51.100.1, ${viewer}, ${cloudFront}`, 2)).toBe(viewer)
    expect(clientKeyFrom(`1.1.1.1, 2.2.2.2, 3.3.3.3, ${viewer}, ${cloudFront}`, 2)).toBe(viewer)
  })

  it('falls back to the constant key when fewer entries than trusted hops arrive', () => {
    expect(clientKeyFrom(null, 2)).toBe(DIRECT_CLIENT)
    expect(clientKeyFrom('10.0.0.7', 2)).toBe(DIRECT_CLIENT)
  })
})
