import { describe, expect, it } from 'vitest'
import { TRPCError } from '@trpc/server'
import { NotFoundError, UpstreamUnavailableError } from '../../application/errors'
import { ANONYMOUS } from '../../domain/actor'
import type { TimetableGateway } from '../../application/ports'
import { fakeTimetable } from '../../application/use-cases/test-fakes'
import { testApp } from '../test-app'
import { GENERIC_MESSAGE, toTRPCError } from './error-format'
import { createCallerFactory } from './init'
import { appRouter } from './routers/_app'

const createCaller = createCallerFactory(appRouter)

const failing = (error: Error): TimetableGateway => ({
  ...fakeTimetable(),
  searchStops: async () => {
    throw error
  },
})

async function caught(p: Promise<unknown>): Promise<TRPCError> {
  try {
    await p
  } catch (e) {
    return e as TRPCError
  }
  throw new Error('expected a failure')
}

/** The shape the HTTP adapter sends, built by the router's own errorFormatter. */
function sentShape(error: TRPCError) {
  return appRouter._def._config.errorFormatter({
    error,
    type: 'query',
    path: 'stops.search',
    input: undefined,
    ctx: undefined,
    shape: { message: error.message, code: -32603, data: { code: error.code, httpStatus: 500, path: 'stops.search', stack: error.stack } },
  }) as { message: string; data: Record<string, unknown> }
}

describe('tRPC error format', () => {
  it('TM-I-05: an unknown error reaches the client as a generic message with no stack', async () => {
    const caller = createCaller({ actor: ANONYMOUS, useCases: testApp({ timetable: failing(new Error('connect ECONNREFUSED 10.0.0.5:5432 password=hunter2')) }).useCases })
    const err = await caught(caller.stops.search({ name: 'stop' }))
    expect(err.code).toBe('INTERNAL_SERVER_ERROR')
    const shape = sentShape(err)
    expect(shape.message).toBe(GENERIC_MESSAGE)
    expect(JSON.stringify(shape)).not.toMatch(/ECONNREFUSED|hunter2|stack/)
  })

  it('TM-I-05: bad input gives BAD_REQUEST with flattened field errors and no internals', async () => {
    const caller = createCaller({ actor: ANONYMOUS, useCases: testApp().useCases })
    const err = await caught(caller.stops.search({ name: 'x', limit: 500 }))
    expect(err.code).toBe('BAD_REQUEST')
    const shape = sentShape(err)
    expect(shape.message).toBe('Invalid input')
    expect(Object.keys(shape.data.fieldErrors as object).sort()).toEqual(['limit', 'name'])
    expect(shape.data.stack).toBeUndefined()
  })

  it('maps each application error to its code and keeps our own message', () => {
    expect(toTRPCError(new NotFoundError('stop'))?.code).toBe('NOT_FOUND')
    expect(toTRPCError(new UpstreamUnavailableError('timeout'))?.message).toBe('The timetable is unavailable right now')
    expect(toTRPCError(new Error('x'))).toBeNull()
  })
})
