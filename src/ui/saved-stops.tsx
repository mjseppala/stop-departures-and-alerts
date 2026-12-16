'use client'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { TRPCClientError } from '@trpc/client'
import Link from 'next/link'
import type { SavedStopView } from '../adapters/contracts/view-models'
import { useTRPC } from './trpc/client'

const isUnauthorized = (e: unknown) => e instanceof TRPCClientError && e.data?.code === 'UNAUTHORIZED'

/** The signed-in rider's saved stops, with an optimistic remove (tRPC mutation). */
export function SavedStops() {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const listKey = trpc.favourites.list.queryKey()
  const list = useQuery({ ...trpc.favourites.list.queryOptions(), retry: (n, e) => !isUnauthorized(e) && n < 2 })
  const remove = useMutation(
    trpc.favourites.remove.mutationOptions({
      // Optimistic update, as in TanStack Query's guide "Optimistic Updates" (via the cache).
      onMutate: async ({ stopId }) => {
        await queryClient.cancelQueries({ queryKey: listKey })
        const previous = queryClient.getQueryData<SavedStopView[]>(listKey)
        queryClient.setQueryData<SavedStopView[]>(listKey, (old) => old?.filter((s) => s.stopId !== stopId))
        return { previous }
      },
      onError: (_e, _v, context) => queryClient.setQueryData(listKey, context?.previous),
      onSettled: () => queryClient.invalidateQueries({ queryKey: listKey }),
    }),
  )

  let body
  if (list.isPending) body = <p className="muted">Loading your saved stops…</p>
  else if (list.isError && isUnauthorized(list.error))
    body = (
      <p>
        <Link href="/sign-in">Sign in</Link> to see the stops you have saved.
      </p>
    )
  else if (list.isError) body = <p>Your saved stops cannot be shown right now.</p>
  else if (list.data.length === 0) body = <p>No saved stops yet. Open a stop&apos;s departures and choose Save this stop.</p>
  else
    body = (
      <ul className="plain-list">
        {list.data.map((s) => (
          <li key={s.stopId} className="row">
            <Link href={`/stops/${s.stopId}/departures`}>{s.name}</Link>
            <button type="button" onClick={() => remove.mutate({ stopId: s.stopId })} aria-label={`Remove ${s.name}`}>
              Remove
            </button>
          </li>
        ))}
      </ul>
    )

  return (
    <section aria-labelledby="saved-h" className="card">
      <h2 id="saved-h">Your saved stops</h2>
      {body}
      <p role="status" aria-live="polite" className="muted">
        {remove.isError ? 'The stop could not be removed. It is shown again.' : ''}
      </p>
    </section>
  )
}
