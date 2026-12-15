import { TRPCError, type TRPC_ERROR_CODE_KEY } from '@trpc/server'
import { z } from 'zod'
import { ForbiddenError, NotFoundError, RateLimitedError, UnauthenticatedError, UpstreamUnavailableError } from '../../application/errors'
import { DomainError } from '../../domain/errors'

export const GENERIC_MESSAGE = 'Something went wrong. Please try again.'

/** The tRPC column of the error table in docs/architecture.md. Null: not an expected error. */
export function toTRPCError(e: unknown): TRPCError | null {
  if (e instanceof TRPCError) return null
  if (e instanceof DomainError) return new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid input', cause: e })
  if (e instanceof UnauthenticatedError) return new TRPCError({ code: 'UNAUTHORIZED', message: 'Sign in first' })
  if (e instanceof ForbiddenError) return new TRPCError({ code: 'FORBIDDEN', message: 'Not allowed' })
  if (e instanceof NotFoundError) return new TRPCError({ code: 'NOT_FOUND', message: 'Not found' })
  if (e instanceof RateLimitedError) return new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'Too many attempts; wait a minute' })
  if (e instanceof UpstreamUnavailableError) return new TRPCError({ code: 'SERVICE_UNAVAILABLE', message: 'The timetable is unavailable right now' })
  return null
}

const MAPPED: ReadonlySet<TRPC_ERROR_CODE_KEY> = new Set(['BAD_REQUEST', 'UNAUTHORIZED', 'FORBIDDEN', 'NOT_FOUND', 'TOO_MANY_REQUESTS', 'SERVICE_UNAVAILABLE'])

interface Shape {
  message: string
  code: number
  data: { code: TRPC_ERROR_CODE_KEY; httpStatus: number; path?: string; stack?: string; [k: string]: unknown }
}

/**
 * What a client sees (TM-I-05): field errors for bad input, our own message for mapped errors and a generic
 * one for everything else; never a stack. Validation of the output (a server fault) is generic too.
 */
export function formatError({ shape, error }: { shape: Shape; error: TRPCError }) {
  const data = { ...shape.data }
  delete data.stack
  if (error.code === 'BAD_REQUEST' && error.cause instanceof z.ZodError) {
    return { ...shape, message: 'Invalid input', data: { ...data, fieldErrors: z.flattenError(error.cause).fieldErrors } }
  }
  if (error.code === 'BAD_REQUEST' && error.cause instanceof DomainError) {
    return { ...shape, message: 'Invalid input', data: { ...data, fieldErrors: error.cause.field ? { [error.cause.field]: ['Invalid value'] } : {} } }
  }
  return { ...shape, message: MAPPED.has(error.code) ? error.message : GENERIC_MESSAGE, data }
}
