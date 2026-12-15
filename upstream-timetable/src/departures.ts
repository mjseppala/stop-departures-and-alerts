import type { Timetable } from './gtfs'
import { simulateRealtime, type RealtimeState } from './realtime'
import { localDay, serviceDayStart } from './time'

/** One Stoptime as the schema names its fields, plus the ids its object fields resolve from. */
export interface StoptimeOut {
  tripId: string
  stopId: string
  serviceDay: number
  scheduledArrival: number
  realtimeArrival: number
  arrivalDelay: number
  scheduledDeparture: number
  realtimeDeparture: number
  departureDelay: number
  realtime: boolean
  realtimeState: RealtimeState
  headsign: string
}

export interface DepartureQuery {
  startTime: number
  timeRange: number
  numberOfDepartures: number
  omitCanceled: boolean
}

/**
 * Departures from a stop leaving in [startTime, startTime + timeRange), by real-time departure.
 * Every fixture trip runs every day. A time of 25:10:00 belongs to the previous service day, so
 * the day before startTime's date is searched too.
 */
export function departuresAt(tt: Timetable, stopId: string, q: DepartureQuery): StoptimeOut[] {
  const end = q.startTime + q.timeRange
  const days = [...new Set([localDay(q.startTime) - 1, localDay(q.startTime), localDay(end)])]
  const out: StoptimeOut[] = []
  for (const day of days) {
    const serviceDay = serviceDayStart(day)
    for (const st of tt.stopTimesByStop.get(stopId) ?? []) {
      const sim = simulateRealtime(st.tripId)
      if (q.omitCanceled && sim.realtimeState === 'CANCELED') continue
      const realtimeDeparture = st.departure + sim.delay
      const at = serviceDay + realtimeDeparture
      if (at < q.startTime || at >= end) continue
      out.push({
        tripId: st.tripId,
        stopId,
        serviceDay,
        scheduledArrival: st.arrival,
        realtimeArrival: st.arrival + sim.delay,
        arrivalDelay: sim.delay,
        scheduledDeparture: st.departure,
        realtimeDeparture,
        departureDelay: sim.delay,
        realtime: sim.realtime,
        realtimeState: sim.realtimeState,
        headsign: tt.trips.get(st.tripId)?.headsign ?? '',
      })
    }
  }
  out.sort((a, b) => a.serviceDay + a.realtimeDeparture - (b.serviceDay + b.realtimeDeparture) || a.tripId.localeCompare(b.tripId))
  return out.slice(0, Math.max(0, q.numberOfDepartures))
}
