import { describe, expect, it } from 'vitest'
import { UpstreamUnavailableError } from '../../../application/errors'
import { createUpstream } from '../../../../upstream-timetable/src/upstream'
import { createTimetableGateway } from './gateway'

const URL_LOCAL = 'http://127.0.0.1:4000/graphql'
const START = Date.parse('2026-12-16T08:00:00+02:00') / 1000
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const gatewayAnswering = (respond: (init: RequestInit) => Promise<Response> | Response, timeoutMs?: number) =>
  createTimetableGateway({ fetch: async (_url, init) => respond(init), url: URL_LOCAL, timeoutMs })

const stoptime = {
  serviceDay: 1_797_372_000,
  scheduledDeparture: 30_000,
  realtimeDeparture: 30_060,
  departureDelay: 60,
  realtime: true,
  realtimeState: 'UPDATED',
  headsign: 'Munkkiniemi',
  trip: { route: { gtfsId: 'HSL:1004', shortName: '4' } },
}

describe('timetable gateway failures', () => {
  it('TM-D-01: a slow upstream times out as UpstreamUnavailableError', async () => {
    const gw = gatewayAnswering(
      (init) => new Promise((_resolve, reject) => init.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))),
      50,
    )
    await expect(gw.departures('HSL:1020444', { startTime: START, count: 5 })).rejects.toEqual(new UpstreamUnavailableError('timeout'))
  })

  it('TM-D-01: a fetch that ignores the abort signal still times out', async () => {
    const gw = gatewayAnswering(() => new Promise<Response>(() => {}), 50)
    await expect(gw.listRoutes()).rejects.toBeInstanceOf(UpstreamUnavailableError)
  })

  it('TM-D-01: an upstream that is down gives UpstreamUnavailableError', async () => {
    const gw = gatewayAnswering(() => Promise.reject(new TypeError('fetch failed: connect ECONNREFUSED')))
    await expect(gw.getStop('HSL:1020444')).rejects.toBeInstanceOf(UpstreamUnavailableError)
  })

  it('TM-D-01: HTTP 503, errors without data and a response of the wrong shape give UpstreamUnavailableError', async () => {
    await expect(gatewayAnswering(() => new Response('busy', { status: 503 })).listRoutes()).rejects.toBeInstanceOf(UpstreamUnavailableError)
    await expect(gatewayAnswering(() => json({ errors: [{ message: 'Syntax Error' }] }, 400)).listRoutes()).rejects.toBeInstanceOf(UpstreamUnavailableError)
    await expect(gatewayAnswering(() => json({ data: { stop: { stoptimesWithoutPatterns: [{ serviceDay: 'soon' }] } } })).departures('HSL:1', { startTime: START, count: 1 })).rejects.toBeInstanceOf(UpstreamUnavailableError)
    await expect(gatewayAnswering(() => json({ data: { stops: 'many' } })).searchStops('a', { first: 5 })).rejects.toBeInstanceOf(UpstreamUnavailableError)
    await expect(gatewayAnswering(() => new Response('<html>')).listRoutes()).rejects.toBeInstanceOf(UpstreamUnavailableError)
  })

  it('TM-D-01: errors beside data return what mapped, flagged partial', async () => {
    const gw = gatewayAnswering(() => json({ data: { stop: { stoptimesWithoutPatterns: [stoptime, null] } }, errors: [{ message: 'Unexpected error.' }] }))
    const result = await gw.departures('HSL:1020444', { startTime: START, count: 2 })
    expect(result.partial).toBe(true)
    expect(result.departures).toEqual([expect.objectContaining({ routeId: 'HSL:1004', routeShortName: '4', departureDelay: 60 })])
  })

  it('TM-D-01: the upstream stop that always fails is partial through the real service', async () => {
    const yoga = createUpstream({ now: () => START * 1000 })
    const gw = createTimetableGateway({ fetch: (url, init) => yoga.fetch(url, init), url: URL_LOCAL })
    expect(await gw.departures('HSL:0000000', { startTime: START, count: 5 })).toEqual({ departures: [], partial: true })
  })

  it('reports a missing object in a partial answer as unavailable, not as not found', async () => {
    const gw = gatewayAnswering(() => json({ data: { stop: null }, errors: [{ message: 'Unexpected error.' }] }))
    await expect(gw.getStop('HSL:1020444')).rejects.toBeInstanceOf(UpstreamUnavailableError)
  })
})

describe('timetable gateway requests', () => {
  it('sends a named operation with variables, the GraphQL Accept header and the key only as a header', async () => {
    let seen: { url: URL; init: RequestInit } | undefined
    const gw = createTimetableGateway({
      fetch: async (url, init) => {
        seen = { url, init }
        return json({ data: { stop: null } })
      },
      url: 'https://api.digitransit.fi/routing/v2/hsl/gtfs/v1',
      key: 'test-key-not-real',
    })
    expect(await gw.getStop('HSL:1020444')).toBeNull()
    const headers = seen!.init.headers as Record<string, string>
    expect(headers.accept).toBe('application/graphql-response+json, application/json')
    expect(headers['digitransit-subscription-key']).toBe('test-key-not-real')
    expect(seen!.url.search).toBe('')
    const body = JSON.parse(seen!.init.body as string)
    expect(body.query).toMatch(/^\s*query StopDetail\(\$id: String!\)/)
    expect(body.variables).toEqual({ id: 'HSL:1020444' })
  })
})
