import { initTRPC, TRPCError } from '@trpc/server'
import type { Actor } from '../../domain/actor'
import type { UseCases } from '../../application/use-cases'
import { formatError, toTRPCError } from './error-format'

/** Built per request by the route handler: the verified actor and the use cases. Never throws for a missing session. */
export interface TrpcContext {
  actor: Actor
  useCases: UseCases
}

// Shape from the tRPC App Router guide (https://trpc.io/docs/client/tanstack-react-query/server-components), v11.
const t = initTRPC.context<TrpcContext>().create({ errorFormatter: formatError })

/** Turns the application's errors into tRPC codes, in one place. */
const mapErrors = t.middleware(async ({ next }) => {
  const result = await next()
  if (!result.ok) {
    const mapped = toTRPCError(result.error.cause)
    if (mapped) throw mapped
  }
  return result
})

export const router = t.router
export const createCallerFactory = t.createCallerFactory
export const publicProcedure = t.procedure.use(mapErrors)

/** Signed in. The use case checks again; this answers early and narrows the actor's type. */
export const protectedProcedure = publicProcedure.use(({ ctx, next }) => {
  const actor = ctx.actor
  if (actor.kind !== 'user') throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Sign in first' })
  return next({ ctx: { ...ctx, actor } })
})
