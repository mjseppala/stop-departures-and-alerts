'use client'
import { useSuspenseQuery } from '@tanstack/react-query'
import type { DepartureView } from '../adapters/contracts/view-models'
import { NoticeList } from './notice-list'
import { useTRPC } from './trpc/client'

const REFRESH_MS = 30_000

/** The board, server-rendered from the prefetched query and refreshed every 30 s without moving focus. */
export function DepartureBoard({ stopId }: { stopId: string }) {
  const trpc = useTRPC()
  const board = useSuspenseQuery({ ...trpc.departures.byStop.queryOptions({ stopId }), refetchInterval: REFRESH_MS })
  const { data } = board

  return (
    <>
      <p role="status" aria-live="polite" className="muted">
        {board.isRefetchError
          ? `Could not refresh. Showing departures retrieved at ${data.retrievedAtText}.`
          : `Simulated real time, retrieved at ${data.retrievedAtText}. Refreshes every 30 seconds.`}
      </p>
      {data.notices.length > 0 && (
        <section aria-labelledby="board-notices">
          <h2 id="board-notices">Notices for these lines</h2>
          <NoticeList notices={data.notices} level={3} />
        </section>
      )}
      {data.partial && <p className="notice notice-warning">Some departures could not be loaded; the list may be incomplete.</p>}
      <h2>Next departures</h2>
      {data.departures.length === 0 ? (
        <p>No departures in the next hours.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <caption className="visually-hidden">Next departures from {data.stop.name}</caption>
            <thead>
              <tr>
                <th scope="col">Line</th>
                <th scope="col">Destination</th>
                <th scope="col">Departs</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.departures.map((d) => (
                <Row key={`${d.routeId}-${d.iso}-${d.headsign}`} d={d} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

function Row({ d }: { d: DepartureView }) {
  return (
    <tr className={d.cancelled ? 'cancelled' : undefined}>
      <td className="line">{d.line}</td>
      <td>{d.headsign}</td>
      <td>
        <time dateTime={d.iso}>{d.time}</time>{' '}
        <span className="muted departs-detail">
          in {d.minutesAway} min{d.time !== d.scheduledTime && ` (timetable ${d.scheduledTime})`}
        </span>
      </td>
      <td className="status">{d.status}</td>
    </tr>
  )
}
