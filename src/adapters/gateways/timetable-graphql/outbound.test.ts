import { describe, expect, it } from 'vitest'
import { UpstreamUnavailableError } from '../../../application/errors'
import { checkUpstreamUrl, createOutbound, upstreamConfigFromEnv } from './outbound'

const LOCAL = 'http://127.0.0.1:4000/graphql'
const post = (respond: (url: URL, init: RequestInit) => Promise<Response>, maxBytes?: number) =>
  createOutbound({ fetch: respond, url: LOCAL, maxBytes })({ query: 'query Q { __typename }' })

describe('outbound HTTP to the timetable upstream', () => {
  it('TM-S-03: refuses a host that is not on the allow-list', () => {
    for (const url of ['https://example.com/graphql', 'http://127.0.0.1:5432/', 'http://localhost:4000/graphql', 'https://api.digitransit.fi.example.com/']) {
      expect(() => checkUpstreamUrl(url), url).toThrow(/allow-list/)
    }
  })

  it('TM-S-03: refuses plain http to a host that is not loopback, and credentials in the URL', () => {
    expect(() => checkUpstreamUrl('http://api.digitransit.fi/routing/v2/hsl/gtfs/v1')).toThrow(/https/)
    expect(() => checkUpstreamUrl('https://user:pw@api.digitransit.fi/')).toThrow(/credentials/)
    expect(checkUpstreamUrl('https://api.digitransit.fi/routing/v2/hsl/gtfs/v1').host).toBe('api.digitransit.fi')
    expect(checkUpstreamUrl(LOCAL).host).toBe('127.0.0.1:4000')
  })

  it('TM-S-03: the live switch from the environment goes through the same check', () => {
    expect(upstreamConfigFromEnv({})).toEqual({ url: LOCAL })
    expect(upstreamConfigFromEnv({ SDA_TIMETABLE_GRAPHQL_URL: 'https://api.digitransit.fi/routing/v2/hsl/gtfs/v1', SDA_DIGITRANSIT_KEY: 'k' })).toEqual({
      url: 'https://api.digitransit.fi/routing/v2/hsl/gtfs/v1',
      key: 'k',
    })
    expect(() => upstreamConfigFromEnv({ SDA_TIMETABLE_GRAPHQL_URL: 'http://169.254.169.254/latest' })).toThrow(/allow-list/)
  })

  it('TM-S-03: asks fetch not to follow redirects and refuses a redirect response', async () => {
    let redirectMode: RequestRedirect | undefined
    const answer = post(async (_url, init) => {
      redirectMode = init.redirect
      return new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/' } })
    })
    await expect(answer).rejects.toEqual(new UpstreamUnavailableError('redirect refused'))
    expect(redirectMode).toBe('error')
  })

  it('TM-S-03: refuses an oversized body, by its Content-Length and while streaming', async () => {
    const big = JSON.stringify({ data: { x: 'a'.repeat(5000) } })
    await expect(post(async () => new Response(big, { headers: { 'content-length': String(big.length) } }), 1000)).rejects.toEqual(
      new UpstreamUnavailableError('response too large'),
    )
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < 10; i++) c.enqueue(new TextEncoder().encode('a'.repeat(500)))
        c.close()
      },
    })
    await expect(post(async () => new Response(stream), 1000)).rejects.toEqual(new UpstreamUnavailableError('response too large'))
  })

  it('returns the parsed JSON of a normal answer', async () => {
    await expect(post(async () => new Response('{"data":{"__typename":"QueryType"}}'))).resolves.toEqual({ data: { __typename: 'QueryType' } })
  })
})
