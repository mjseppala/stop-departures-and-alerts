import 'server-only'
// From the tRPC guide "Set up with React Server Components" (https://trpc.io/docs/client/tanstack-react-query/server-components).
import { dehydrate, HydrationBoundary } from '@tanstack/react-query'
import { createTRPCOptionsProxy } from '@trpc/tanstack-react-query'
import { cache, type ReactNode } from 'react'
import { appRouter } from '../../adapters/trpc/routers/_app'
import type { TrpcContext } from '../../adapters/trpc/init'
import { getApp } from '../../main/composition-root'
import { getActor } from '../../main/request'
import { makeQueryClient } from './query-client'

/** One query client and one context per request. */
export const getQueryClient = cache(makeQueryClient)
const createContext = cache(async (): Promise<TrpcContext> => {
  const actor = await getActor()
  return { actor, useCases: (await getApp()).useCases }
})

export const trpc = createTRPCOptionsProxy({ ctx: createContext, router: appRouter, queryClient: getQueryClient })

export function HydrateClient({ children }: { children: ReactNode }) {
  return <HydrationBoundary state={dehydrate(getQueryClient())}>{children}</HydrationBoundary>
}
