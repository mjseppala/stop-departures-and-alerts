import { cacheLife, cacheTag } from 'next/cache'
import Link from 'next/link'
import { linesScreen } from '@/main/screens'
import { SavedStops } from '@/ui/saved-stops'
import { StopSearch } from '@/ui/stop-search'

async function getLines() {
  'use cache'
  cacheLife('hours')
  cacheTag('timetable')
  return linesScreen()
}

export default async function Home() {
  const lines = await getLines()
  return (
    <>
      <h1>Tram stop departures</h1>
      <p className="lead">Next departures and disruption notices for two tram lines. Real-time values are simulated.</p>
      <section aria-labelledby="lines-h">
        <h2 id="lines-h">Lines</h2>
        <ul className="card-grid">
          {lines.map((l) => (
            <li key={l.id} className="card line-card">
              <Link href={`/routes/${l.id}`} prefetch={true}>
                <span className="line-badge">{l.shortName}</span> <span>{l.longName}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <div className="card-grid">
        <StopSearch />
        <SavedStops />
      </div>
    </>
  )
}
