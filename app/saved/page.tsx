import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { getActor } from '@/main/request'
import { savedScreen } from '@/main/screens'
import { removeStop } from '../_actions/favourites'

export const metadata: Metadata = { title: 'Saved stops', robots: { index: false } }

export default function SavedPage() {
  return (
    <>
      <h1>Saved stops</h1>
      <Suspense fallback={<p>Loading your saved stops…</p>}>
        <Saved />
      </Suspense>
    </>
  )
}

async function Saved() {
  const screen = await savedScreen(await getActor())
  if (screen.kind === 'unavailable') return <p className="notice notice-warning">The timetable is unavailable right now. Try again in a minute.</p>
  if (screen.kind !== 'ok') return <p>Your saved stops cannot be shown.</p>
  if (screen.view.length === 0) return <p>No saved stops yet. Open a stop&apos;s departures and choose Save this stop.</p>
  return (
    <ul className="plain-list narrow">
      {screen.view.map((s) => (
        <li key={s.stopId} className="row">
          {s.inTimetable ? <Link href={`/stops/${s.stopId}/departures`}>{s.name}</Link> : <span>{s.name} (no longer in the timetable)</span>}
          <form action={removeStop}>
            <input type="hidden" name="stopId" value={s.stopId} />
            <button type="submit" aria-label={`Remove ${s.name}`}>
              Remove
            </button>
          </form>
        </li>
      ))}
    </ul>
  )
}
