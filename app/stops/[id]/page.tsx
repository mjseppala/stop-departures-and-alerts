import type { Metadata } from 'next'
import { cacheLife, cacheTag } from 'next/cache'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { dateTime } from '@/adapters/presenters/presenters'
import { stopScreen, timetableIdsScreen } from '@/main/screens'

type Props = { params: Promise<{ id: string }> }

/** Prerendered and revalidated (ISR): cached for hours, tagged 'timetable' for POST /api/v1/revalidate. */
async function getStop(id: string) {
  'use cache'
  cacheLife('hours')
  cacheTag('timetable')
  return { view: await stopScreen(id), generatedAt: Date.now() }
}

export async function generateStaticParams() {
  const { stopIds } = await timetableIdsScreen()
  // Encoded: Next.js 16.5.1 looks prerendered pages up by the percent-encoded path, so "HSL:1" must be built as "HSL%3A1".
  return stopIds.map((id) => ({ id: encodeURIComponent(id) }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { view } = await getStop((await params).id)
  return { title: view ? `${view.name}${view.code ? ` (${view.code})` : ''}` : 'Stop not found' }
}

export default function StopPage({ params }: Props) {
  return (
    <Suspense fallback={<p>Loading the stop…</p>}>
      <Stop params={params} />
    </Suspense>
  )
}

async function Stop({ params }: Props) {
  const { view, generatedAt } = await getStop((await params).id)
  if (!view) notFound()
  return (
    <>
      <h1>{view.name}</h1>
      <dl className="facts">
        <dt>Stop code</dt>
        <dd>{view.code ?? 'none'}</dd>
        <dt>Platform</dt>
        <dd>{view.platform ?? 'none'}</dd>
        <dt>Accessibility</dt>
        <dd>{view.wheelchair}</dd>
        <dt>Lines</dt>
        <dd>
          <ul className="inline-list">
            {view.lines.map((l) => (
              <li key={l.id}>
                <Link href={`/routes/${l.id}`}>
                  <span className="line-badge">{l.shortName}</span> {l.longName}
                </Link>
              </li>
            ))}
          </ul>
        </dd>
      </dl>
      <p>
        <Link href={`/stops/${view.id}/departures`} className="button-link">
          Next departures
        </Link>
      </p>
      <p className="muted">Timetable generated at {dateTime(generatedAt)}.</p>
    </>
  )
}
