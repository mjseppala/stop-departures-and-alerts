import type { Metadata } from 'next'
import { cacheLife, cacheTag } from 'next/cache'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { dateTime } from '@/adapters/presenters/presenters'
import { routeScreen, timetableIdsScreen } from '@/main/screens'

type Props = { params: Promise<{ id: string }> }

/** Prerendered and revalidated (ISR): cached for hours, tagged 'timetable' for POST /api/v1/revalidate. */
async function getRoute(id: string) {
  'use cache'
  cacheLife('hours')
  cacheTag('timetable')
  return { view: await routeScreen(id), generatedAt: Date.now() }
}

export async function generateStaticParams() {
  const { routeIds } = await timetableIdsScreen()
  // Encoded for the same reason as in app/stops/[id]/page.tsx.
  return routeIds.map((id) => ({ id: encodeURIComponent(id) }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { view } = await getRoute((await params).id)
  return { title: view ? `Line ${view.shortName}` : 'Line not found' }
}

export default function RoutePage({ params }: Props) {
  return (
    <Suspense fallback={<p>Loading the line…</p>}>
      <Route params={params} />
    </Suspense>
  )
}

async function Route({ params }: Props) {
  const { view, generatedAt } = await getRoute((await params).id)
  if (!view) notFound()
  return (
    <>
      <h1>
        Line <span className="line-badge">{view.shortName}</span> {view.longName}
      </h1>
      <div className="card-grid">
        {view.directions.map((d) => (
          <section key={d.directionId} aria-labelledby={`dir-${d.directionId}`} className="card">
            <h2 id={`dir-${d.directionId}`}>Towards {d.headsign}</h2>
            <ol className="stop-list">
              {d.stops.map((s) => (
                <li key={s.id}>
                  <Link href={`/stops/${s.id}`}>{s.name}</Link> <span className="muted">{s.code}</span>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
      <p className="muted">Timetable generated at {dateTime(generatedAt)}.</p>
    </>
  )
}
