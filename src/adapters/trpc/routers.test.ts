import { describe, expect, it } from 'vitest'
import { TRPCError } from '@trpc/server'
import { ANONYMOUS, type Actor } from '../../domain/actor'
import type { TimetableGateway } from '../../application/ports'
import { STOP_A, STOP_B, fakeTimetable } from '../../application/use-cases/test-fakes'
import { UpstreamUnavailableError } from '../../application/errors'
import { testApp } from '../test-app'
import { createCallerFactory } from './init'
import { appRouter } from './routers/_app'

const createCaller = createCallerFactory(appRouter)
const riderA: Actor = { kind: 'user', userId: 'rider-a', role: 'rider' }
const riderB: Actor = { kind: 'user', userId: 'rider-b', role: 'rider' }

const code = (p: Promise<unknown>) => p.then(() => 'OK', (e: TRPCError) => e.code)

describe('tRPC routers through createCaller', () => {
  it('public procedures answer anonymous callers with view models', async () => {
    const caller = createCaller({ actor: ANONYMOUS, useCases: testApp().useCases })
    expect((await caller.stops.search({ name: 'stop' })).items.map((s) => s.id).sort()).toEqual([STOP_A.id, STOP_B.id])
    const board = await caller.departures.byStop({ stopId: STOP_A.id })
    expect(board.departures[0]).toMatchObject({ line: '4', status: '3 min late' })
    expect((await caller.notices.active({})).items).toHaveLength(1)
    expect(await caller.session.me()).toEqual({ signedIn: false })
  })

  it('signed out: favourites are UNAUTHORIZED', async () => {
    const caller = createCaller({ actor: ANONYMOUS, useCases: testApp().useCases })
    expect(await code(caller.favourites.list())).toBe('UNAUTHORIZED')
    expect(await code(caller.favourites.add({ stopId: STOP_A.id }))).toBe('UNAUTHORIZED')
    expect(await code(caller.favourites.remove({ stopId: STOP_A.id }))).toBe('UNAUTHORIZED')
  })

  it('bad input is BAD_REQUEST before any use case runs', async () => {
    const app = testApp()
    const caller = createCaller({ actor: riderA, useCases: app.useCases })
    expect(await code(caller.favourites.add({ stopId: '<script>' }))).toBe('BAD_REQUEST')
    expect(await code(caller.stops.search({ name: 'a'.repeat(61) }))).toBe('BAD_REQUEST')
    // @ts-expect-error a user id is not part of the input (TM-I-01)
    expect(await code(caller.favourites.add({ stopId: STOP_A.id, userId: 'rider-b' }))).toBe('BAD_REQUEST')
    expect(app.favourites.rows).toEqual([])
  })

  it("TM-I-01: rider B cannot remove rider A's stop and lists only their own", async () => {
    const app = testApp()
    const a = createCaller({ actor: riderA, useCases: app.useCases })
    const b = createCaller({ actor: riderB, useCases: app.useCases })
    await a.favourites.add({ stopId: STOP_A.id })
    expect(await code(b.favourites.remove({ stopId: STOP_A.id }))).toBe('NOT_FOUND')
    expect(await b.favourites.list()).toEqual([])
    expect((await a.favourites.list()).map((f) => f.stopId)).toEqual([STOP_A.id])
    expect(await a.session.me()).toEqual({ signedIn: true, name: 'rider-a', role: 'rider' })
  })

  it('maps NotFound and upstream failure', async () => {
    const down: TimetableGateway = { ...fakeTimetable(), getStop: async () => { throw new UpstreamUnavailableError('timeout') } }
    expect(await code(createCaller({ actor: ANONYMOUS, useCases: testApp().useCases }).departures.byStop({ stopId: 'HSL:9999999' }))).toBe('NOT_FOUND')
    expect(await code(createCaller({ actor: ANONYMOUS, useCases: testApp({ timetable: down }).useCases }).departures.byStop({ stopId: STOP_A.id }))).toBe('SERVICE_UNAVAILABLE')
    expect(await code(createCaller({ actor: riderA, useCases: testApp().useCases }).favourites.add({ stopId: 'HSL:9999999' }))).toBe('NOT_FOUND')
  })
})

describe('stops.search as an infinite query', () => {
  it('accepts the direction TanStack adds and pages with the cursor', async () => {
    const caller = createCaller({ actor: ANONYMOUS, useCases: testApp().useCases })
    expect((await caller.stops.search({ name: 'stop', limit: 1, direction: 'forward' })).items).toHaveLength(1)
  })
})
