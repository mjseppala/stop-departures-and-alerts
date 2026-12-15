import { describe, expect, it } from 'vitest'
import { loadTimetable } from './gtfs'
import { simulateRealtime } from './realtime'
import { ERROR_STOP_ID, createUpstream } from './upstream'

const NOW = Date.parse('2026-12-16T08:00:00+02:00')
const yoga = createUpstream({ now: () => NOW })

async function query(q: string, variables?: Record<string, unknown>) {
  const res = await yoga.fetch('http://upstream.test/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/graphql-response+json' },
    body: JSON.stringify({ query: q, variables }),
  })
  return { status: res.status, body: (await res.json()) as { data?: any; errors?: { message: string }[] } } // eslint-disable-line @typescript-eslint/no-explicit-any -- test reads arbitrary JSON
}

describe('simulated real time', () => {
  it('is the same for the same trip every time', () => {
    expect(simulateRealtime('HSL:1004_20261214_Ke_1_0527')).toEqual(simulateRealtime('HSL:1004_20261214_Ke_1_0527'))
  })

  it('makes most trips on time, some 1 to 4 minutes late and about one in forty cancelled', () => {
    const sims = [...loadTimetable('fixture/hsl-trams').trips.keys()].map(simulateRealtime)
    const cancelled = sims.filter((s) => s.realtimeState === 'CANCELED').length
    const late = sims.filter((s) => s.delay > 0)
    expect(sims.filter((s) => s.delay === 0 && s.realtimeState === 'UPDATED').length / sims.length).toBeGreaterThan(0.5)
    expect(late.every((s) => [60, 120, 180, 240].includes(s.delay))).toBe(true)
    expect(late.length).toBeGreaterThan(0)
    expect(cancelled).toBeGreaterThan(0)
    expect(cancelled / sims.length).toBeLessThan(0.06)
  })
})

describe('the GraphQL service through yoga.fetch', () => {
  it('answers /health with 200', async () => {
    expect((await yoga.fetch('http://upstream.test/health')).status).toBe(200)
  })

  it('returns the next departures of Lasipalatsi from the injected clock', async () => {
    const { status, body } = await query(`query Board($id: String!) {
      stop(id: $id) { name code stoptimesWithoutPatterns(numberOfDepartures: 3) {
        serviceDay scheduledDeparture realtimeDeparture departureDelay realtime realtimeState headsign
        trip { route { gtfsId shortName } } } } }`, { id: 'HSL:1020444' })
    expect(status).toBe(200)
    expect(body.errors).toBeUndefined()
    expect(body.data.stop).toMatchObject({ name: 'Lasipalatsi', code: 'H0101' })
    const deps = body.data.stop.stoptimesWithoutPatterns
    expect(deps).toHaveLength(3)
    for (const d of deps) {
      expect(d.trip.route).toEqual({ gtfsId: 'HSL:1004', shortName: '4' })
      expect(d.headsign).toBe('Munkkiniemi')
      expect(d.serviceDay + d.realtimeDeparture).toBeGreaterThanOrEqual(NOW / 1000)
      expect(d.realtimeDeparture - d.scheduledDeparture).toBe(d.departureDelay)
    }
  })

  it('lists the two tram routes and their patterns', async () => {
    const { body } = await query('query R { routes(transportModes: [TRAM]) { gtfsId shortName mode patterns { directionId headsign stops { gtfsId } } } }')
    expect(body.data.routes.map((r: { shortName: string }) => r.shortName)).toEqual(['4', '9'])
    const four = body.data.routes[0]
    expect(four.patterns[0]).toMatchObject({ directionId: 0, headsign: 'Munkkiniemi' })
    expect(four.patterns[0].stops.map((s: { gtfsId: string }) => s.gtfsId)).toContain('HSL:1020444')
  })

  it(`fails the departures of ${ERROR_STOP_ID} with a masked error beside the rest of the data`, async () => {
    const { status, body } = await query('query E($id: String!) { stop(id: $id) { name stoptimesWithoutPatterns { scheduledDeparture } } }', { id: ERROR_STOP_ID })
    expect(status).toBe(200)
    expect(body.data.stop).toEqual({ name: 'Test stop (departures always fail)', stoptimesWithoutPatterns: null })
    expect(body.errors).toEqual([expect.objectContaining({ message: 'Unexpected error.' })])
  })

  it('returns null for an unknown stop and caps numberOfDepartures at 100', async () => {
    expect((await query('query U { stop(id: "HSL:9999999") { name } }')).body.data.stop).toBeNull()
    const big = await query('query B { stop(id: "HSL:1020444") { stoptimesWithoutPatterns(numberOfDepartures: 100000) { serviceDay } } }')
    expect(big.body.data.stop.stoptimesWithoutPatterns).toHaveLength(100)
  })
})
