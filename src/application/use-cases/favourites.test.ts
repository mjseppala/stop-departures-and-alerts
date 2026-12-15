import { describe, expect, it } from 'vitest'
import { ANONYMOUS } from '../../domain/actor'
import { NotFoundError, UnauthenticatedError } from '../errors'
import { addFavourite } from './add-favourite'
import { listFavourites } from './list-favourites'
import { removeFavourite } from './remove-favourite'
import { RIDER_A, RIDER_B, STOP_A, STOP_B, fakeAudit, fakeFavourites, fakeTimetable, fixedClock } from './test-fakes'

function setup() {
  const favourites = fakeFavourites()
  const timetable = fakeTimetable()
  const audit = fakeAudit()
  const clock = fixedClock()
  return {
    favourites,
    audit,
    add: addFavourite({ favourites, timetable, clock, audit }),
    list: listFavourites({ favourites, timetable }),
    remove: removeFavourite({ favourites, audit }),
  }
}

describe('favourites', () => {
  it('saves a stop under the caller and lists it with its details', async () => {
    const s = setup()
    await s.add(RIDER_A, { stopId: STOP_A.id })
    const list = await s.list(RIDER_A)
    expect(list.map((f) => [f.stopId, f.stop?.name])).toEqual([[STOP_A.id, STOP_A.name]])
    expect(s.favourites.rows[0]?.userId).toBe('rider-a')
    expect(s.audit.events).toEqual([{ action: 'favourite:add', outcome: 'allowed', actor: 'rider-a', target: `stop:${STOP_A.id}` }])
  })

  it('a stop that does not exist is NotFound and nothing is saved', async () => {
    const s = setup()
    await expect(s.add(RIDER_A, { stopId: 'HSL:none' })).rejects.toBeInstanceOf(NotFoundError)
    expect(s.favourites.rows).toEqual([])
  })

  it('anonymous callers are refused, and the refusal is audited', async () => {
    const s = setup()
    await expect(s.add(ANONYMOUS, { stopId: STOP_A.id })).rejects.toBeInstanceOf(UnauthenticatedError)
    await expect(s.list(ANONYMOUS)).rejects.toBeInstanceOf(UnauthenticatedError)
    await expect(s.remove(ANONYMOUS, { stopId: STOP_A.id })).rejects.toBeInstanceOf(UnauthenticatedError)
    expect(s.audit.events.map((e) => e.outcome)).toEqual(['denied', 'denied'])
  })

  it("TM-I-01: rider B cannot remove rider A's stop (NotFound) and lists only their own", async () => {
    const s = setup()
    await s.add(RIDER_A, { stopId: STOP_A.id })
    await s.add(RIDER_B, { stopId: STOP_B.id })
    await expect(s.remove(RIDER_B, { stopId: STOP_A.id })).rejects.toBeInstanceOf(NotFoundError)
    expect((await s.list(RIDER_A)).map((f) => f.stopId)).toEqual([STOP_A.id])
    expect((await s.list(RIDER_B)).map((f) => f.stopId)).toEqual([STOP_B.id])
    await s.remove(RIDER_A, { stopId: STOP_A.id })
    expect(await s.list(RIDER_A)).toEqual([])
  })
})
