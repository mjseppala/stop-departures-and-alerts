'use client'
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { useDeferredValue, useId, useState } from 'react'
import { useTRPC } from './trpc/client'

const MIN = 2

/** Stop search as you type (tRPC, cursor paged). */
export function StopSearch() {
  const trpc = useTRPC()
  const inputId = useId()
  const [text, setText] = useState('')
  const name = useDeferredValue(text.trim())
  const enabled = name.length >= MIN
  const search = useInfiniteQuery({
    ...trpc.stops.search.infiniteQueryOptions({ name, limit: 10 }, { getNextPageParam: (last) => last.nextCursor ?? undefined }),
    enabled,
    placeholderData: keepPreviousData,
  })
  const items = search.data?.pages.flatMap((p) => p.items) ?? []

  let status = ''
  if (enabled && search.isError) status = 'Search is unavailable right now.'
  else if (enabled && search.isSuccess) status = items.length === 0 ? 'No stops match.' : `${items.length} stop${items.length === 1 ? '' : 's'} shown.`

  return (
    <section aria-labelledby={`${inputId}-h`} className="card">
      <h2 id={`${inputId}-h`}>Find a stop</h2>
      <form role="search" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor={inputId}>Stop name or code</label>
        <input id={inputId} type="search" value={text} onChange={(e) => setText(e.target.value)} minLength={MIN} maxLength={60} autoComplete="off" />
      </form>
      <noscript>
        <p>Search needs JavaScript. Every stop is listed on the line pages above.</p>
      </noscript>
      <p role="status" aria-live="polite" className="muted">
        {status}
      </p>
      {items.length > 0 && (
        <ul className="plain-list">
          {items.map((s) => (
            <li key={s.id}>
              <Link href={`/stops/${s.id}`} prefetch={true}>
                {s.name}
              </Link>{' '}
              <span className="muted">
                {s.code}
                {s.platform ? `, platform ${s.platform}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
      {search.hasNextPage && (
        <button type="button" onClick={() => search.fetchNextPage()} disabled={search.isFetchingNextPage}>
          More stops
        </button>
      )}
    </section>
  )
}
