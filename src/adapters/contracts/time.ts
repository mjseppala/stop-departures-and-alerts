/** Times are shown and entered in the network's own zone, whatever the server's zone is. */
export const TIME_ZONE = 'Europe/Helsinki'

const partsFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

function helsinkiParts(t: number): Record<string, number> {
  const out: Record<string, number> = {}
  for (const p of partsFormat.formatToParts(new Date(t))) if (p.type !== 'literal') out[p.type] = Number(p.value)
  return out
}

/** Milliseconds the zone is ahead of UTC at instant t. */
function offsetAt(t: number): number {
  const p = helsinkiParts(t)
  const asUtc = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!)
  return asUtc - Math.floor(t / 1000) * 1000
}

/** "2026-12-15T10:30" read as Helsinki wall-clock time, to Unix milliseconds. Null when not a real time. */
export function helsinkiLocalToEpoch(local: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local)
  if (!m) return null
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number]
  const wall = Date.UTC(y, mo - 1, d, h, mi)
  if (Number.isNaN(wall)) return null
  // Two passes settle the offset also next to a daylight-saving change.
  let t = wall - offsetAt(wall)
  t = wall - offsetAt(t)
  const back = helsinkiParts(t)
  if (back.year !== y || back.month !== mo || back.day !== d || back.hour !== h || back.minute !== mi) return null
  return t
}

/** Unix milliseconds to the value a datetime-local input shows in Helsinki. */
export function epochToHelsinkiLocal(t: number): string {
  const p = helsinkiParts(t)
  const two = (n: number | undefined) => String(n).padStart(2, '0')
  return `${p.year}-${two(p.month)}-${two(p.day)}T${two(p.hour)}:${two(p.minute)}`
}
