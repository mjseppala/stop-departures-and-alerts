/** Service-day arithmetic in the feed's time zone, as GTFS and OpenTripPlanner define it. */
export const TIME_ZONE = 'Europe/Helsinki'

const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

function wallClock(ms: number) {
  const p = Object.fromEntries(parts.formatToParts(ms).map((x) => [x.type, Number(x.value)]))
  return { y: p.year!, m: p.month!, d: p.day!, h: p.hour!, min: p.minute!, s: p.second! }
}

/** Offset of local time from UTC at an instant, in milliseconds. */
function offsetMs(ms: number): number {
  const w = wallClock(ms)
  return Date.UTC(w.y, w.m - 1, w.d, w.h, w.min, w.s) - Math.floor(ms / 1000) * 1000
}

/** "HH:MM:SS" to seconds; hours may be 24 or more (a trip that runs past midnight). */
export function parseGtfsTime(t: string): number {
  const m = /^(\d{1,3}):([0-5]\d):([0-5]\d)$/.exec(t)
  if (!m) throw new Error(`bad GTFS time ${t}`)
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
}

/** A calendar date as a day number (days since 1970-01-01), which makes "the day before" a subtraction. */
export type DayNumber = number

/** The local service date that contains a Unix time (seconds). */
export function localDay(unixSeconds: number): DayNumber {
  const w = wallClock(unixSeconds * 1000)
  return Date.UTC(w.y, w.m - 1, w.d) / 86_400_000
}

/**
 * Unix seconds of the service day's start: local noon minus 12 hours (GTFS reference; OpenTripPlanner's
 * serviceDay). It equals local midnight except on daylight-saving days, where it keeps times after the
 * change on the right wall-clock hour.
 */
export function serviceDayStart(day: DayNumber): number {
  const noonUtc = day * 86_400_000 + 12 * 3_600_000
  // shortcut: reads the offset at 12:00 UTC (14:00 or 15:00 in Helsinki), after the 03:00/04:00 change; a zone changing near noon needs more.
  return (noonUtc - offsetMs(noonUtc)) / 1000 - 12 * 3600
}
