import { describe, expect, it } from 'vitest'
import { departuresAt } from './departures'
import { loadTimetable } from './gtfs'
import { localDay, parseGtfsTime, serviceDayStart } from './time'

const unix = (iso: string) => Date.parse(iso) / 1000
const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000

describe('service-day arithmetic (Europe/Helsinki)', () => {
  it('parses GTFS times past midnight', () => {
    expect(parseGtfsTime('05:27:00')).toBe(19_620)
    expect(parseGtfsTime('25:10:00')).toBe(90_600)
    expect(() => parseGtfsTime('5:61:00')).toThrow()
  })

  it('starts an ordinary service day at local midnight', () => {
    expect(serviceDayStart(day('2026-12-16'))).toBe(unix('2026-12-16T00:00:00+02:00'))
    expect(serviceDayStart(day('2026-07-01'))).toBe(unix('2026-07-01T00:00:00+03:00'))
  })

  it('puts a 25:10:00 departure at 01:10 on the next calendar day', () => {
    expect(serviceDayStart(day('2026-12-16')) + parseGtfsTime('25:10:00')).toBe(unix('2026-12-17T01:10:00+02:00'))
  })

  it('keeps wall-clock times right on the spring-forward day (2027-03-28)', () => {
    const start = serviceDayStart(day('2027-03-28'))
    expect(start).toBe(unix('2027-03-28T12:00:00+03:00') - 12 * 3600) // noon minus 12 h, an hour before local midnight
    expect(start + parseGtfsTime('05:00:00')).toBe(unix('2027-03-28T05:00:00+03:00'))
  })

  it('keeps wall-clock times right on the fall-back day (2026-10-25)', () => {
    const start = serviceDayStart(day('2026-10-25'))
    expect(start).toBe(unix('2026-10-25T12:00:00+02:00') - 12 * 3600)
    expect(start + parseGtfsTime('05:00:00')).toBe(unix('2026-10-25T05:00:00+02:00'))
  })

  it('finds the local date of an instant', () => {
    expect(localDay(unix('2026-12-16T23:30:00+02:00'))).toBe(day('2026-12-16'))
    expect(localDay(unix('2026-12-16T22:30:00Z'))).toBe(day('2026-12-17'))
  })
})

describe('departuresAt on the fixture', () => {
  const tt = loadTimetable('fixture/hsl-trams')

  it("finds a 25:10:00 trip after midnight as the previous service day's", () => {
    const found = departuresAt(tt, 'HSL:1111428', { startTime: unix('2026-12-17T01:05:00+02:00'), timeRange: 600, numberOfDepartures: 10, omitCanceled: false })
    const late = found.find((d) => d.tripId === 'HSL:1009_20261214_Ke_1_2453')
    expect(late).toMatchObject({ serviceDay: unix('2026-12-16T00:00:00+02:00'), scheduledDeparture: 90_600 })
  })

  it('returns departures in order of real-time departure, within the window', () => {
    const start = unix('2026-12-16T08:00:00+02:00')
    const found = departuresAt(tt, 'HSL:1020444', { startTime: start, timeRange: 7200, numberOfDepartures: 8, omitCanceled: true })
    expect(found).toHaveLength(8)
    const times = found.map((d) => d.serviceDay + d.realtimeDeparture)
    expect(times).toEqual([...times].sort((a, b) => a - b))
    expect(times.every((t) => t >= start && t < start + 7200)).toBe(true)
    expect(found.every((d) => d.realtimeState !== 'CANCELED')).toBe(true)
  })
})
