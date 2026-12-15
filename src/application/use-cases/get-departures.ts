import type { Actor } from '../../domain/actor'
import type { Notice } from '../../domain/notice'
import type { Departure, StopDetail, StopId } from '../../domain/timetable'
import type { Clock, NoticeRepository, TimetableGateway } from '../ports'
import { NotFoundError } from '../errors'
import { authorize } from '../policy'

export interface DepartureBoard {
  readonly stop: StopDetail
  readonly departures: readonly Departure[]
  /** True when the upstream answered with errors and some data. */
  readonly partial: boolean
  readonly notices: readonly Notice[]
  /** Unix milliseconds at which the board was read. */
  readonly retrievedAt: number
}

const NOTICES_PER_ROUTE = 20

/** Departures for a stop plus the active notices of the lines through it. */
export const getDepartures =
  (deps: { timetable: TimetableGateway; notices: NoticeRepository; clock: Clock }) =>
  async (actor: Actor, input: { stopId: StopId; count: number }): Promise<DepartureBoard> => {
    authorize(actor, 'timetable:read')
    authorize(actor, 'notice:read')
    const stop = await deps.timetable.getStop(input.stopId)
    if (!stop) throw new NotFoundError('stop')
    const now = deps.clock.now()
    const [board, ...noticePages] = await Promise.all([
      deps.timetable.departures(stop.id, { startTime: Math.floor(now / 1000), count: input.count }),
      ...stop.routes.map((r) => deps.notices.listActive(now, { routeId: r.id }, { first: NOTICES_PER_ROUTE })),
    ])
    const byId = new Map<string, Notice>()
    for (const page of noticePages) for (const n of page.items) byId.set(n.id, n)
    const notices = [...byId.values()].sort((a, b) => b.publishedAt - a.publishedAt)
    return { stop, departures: board.departures, partial: board.partial, notices, retrievedAt: now }
  }
