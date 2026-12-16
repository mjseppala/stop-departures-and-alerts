import { TRPCError } from '@trpc/server'
import type { Metadata } from 'next'
import { cacheLife, cacheTag } from 'next/cache'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { StopId } from '@/adapters/contracts/schemas'
import { getActor } from '@/main/request'
import { paramText, stopScreen } from '@/main/screens'
import { DepartureBoard } from '@/ui/departure-board'
import { SaveStopForm } from '@/ui/forms'
import { getQueryClient, HydrateClient, trpc } from '@/ui/trpc/server'
import { saveStop } from '../../../_actions/favourites'

type Props = { params: Promise<{ id: string }> }

async function stopName(id: string) {
  'use cache'
  cacheLife('hours')
  cacheTag('timetable')
  return (await stopScreen(id))?.name ?? null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const name = await stopName((await params).id)
  return { title: name ? `Departures from ${name}` : 'Stop not found' }
}

/** Rendered per request: the session and the clock are read inside the boundary. */
export default function DeparturesPage({ params }: Props) {
  return (
    <Suspense fallback={<p>Loading departures…</p>}>
      <Departures params={params} />
    </Suspense>
  )
}

async function Departures({ params }: Props) {
  const parsed = StopId.safeParse(paramText((await params).id))
  if (!parsed.success) notFound()
  const stopId = parsed.data
  let board
  try {
    // Awaited and hydrated: the table is in the HTML (JavaScript off) and the client refreshes the same query.
    board = await getQueryClient().fetchQuery(trpc.departures.byStop.queryOptions({ stopId }))
  } catch (e) {
    if (e instanceof TRPCError && e.code === 'NOT_FOUND') notFound()
    if (e instanceof TRPCError && e.code === 'SERVICE_UNAVAILABLE') {
      return (
        <>
          <h1>Departures</h1>
          <p className="notice notice-warning">The timetable is unavailable right now. Try again in a minute.</p>
        </>
      )
    }
    throw e
  }
  const actor = await getActor()
  return (
    <>
      <h1>Departures from {board.stop.name}</h1>
      <p className="muted">
        Stop {board.stop.code ?? board.stop.id}
        {board.stop.platform ? `, platform ${board.stop.platform}` : ''} · <Link href={`/stops/${stopId}`}>About this stop</Link>
      </p>
      <HydrateClient>
        <DepartureBoard stopId={stopId} />
      </HydrateClient>
      <div className="actions">
        {actor.kind === 'user' ? (
          <SaveStopForm action={saveStop} stopId={stopId} />
        ) : (
          <p>
            <Link href={`/sign-in?next=${encodeURIComponent(`/stops/${stopId}/departures`)}`}>Sign in to save this stop</Link>
          </p>
        )}
      </div>
    </>
  )
}
