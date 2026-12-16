import { describe, expect, it } from 'vitest'
import { loadConfig } from './config'

const good = {
  SDA_TABLE_NAME: 'sda-table',
  SDA_NOTICE_QUEUE_URL: 'https://127.0.0.1:9297/000000000000/sda-notices',
  SDA_TIMETABLE_GRAPHQL_URL: 'http://127.0.0.1:4000/graphql',
  SDA_SESSION_SECRET: 'ab'.repeat(32),
  SDA_REVALIDATE_SECRET: 'cd'.repeat(32),
  SDA_DEMO_USERS: 'rider-a:rider:pw',
}

describe('config', () => {
  it('accepts a complete environment', () => {
    expect(loadConfig(good).SDA_TABLE_NAME).toBe('sda-table')
  })

  it('fails closed naming the missing variable, never echoing a value', () => {
    const rest = Object.fromEntries(Object.entries(good).filter(([k]) => k !== 'SDA_SESSION_SECRET'))
    expect(() => loadConfig(rest)).toThrow(/SDA_SESSION_SECRET: missing/)
    expect(() => loadConfig({ ...good, SDA_SESSION_SECRET: 'short-secret-value' })).toThrow(/SDA_SESSION_SECRET: must be at least 32 bytes/)
    try {
      loadConfig({ ...good, SDA_SESSION_SECRET: 'short-secret-value' })
    } catch (e) {
      expect(String(e)).not.toContain('short-secret-value')
    }
  })

  it('treats an empty value as missing', () => {
    expect(() => loadConfig({ ...good, SDA_TABLE_NAME: '' })).toThrow(/SDA_TABLE_NAME: missing/)
  })
})

describe('SDA_TRUSTED_PROXY_HOPS', () => {
  it('defaults to 0 and refuses a value that is not a small whole number', () => {
    expect(loadConfig(good).SDA_TRUSTED_PROXY_HOPS).toBe(0)
    expect(loadConfig({ ...good, SDA_TRUSTED_PROXY_HOPS: '2' }).SDA_TRUSTED_PROXY_HOPS).toBe(2)
    expect(() => loadConfig({ ...good, SDA_TRUSTED_PROXY_HOPS: 'all' })).toThrow(/SDA_TRUSTED_PROXY_HOPS/)
    expect(() => loadConfig({ ...good, SDA_TRUSTED_PROXY_HOPS: '-1' })).toThrow(/SDA_TRUSTED_PROXY_HOPS/)
  })
})
