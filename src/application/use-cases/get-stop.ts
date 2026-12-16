import type { Actor } from '../../domain/actor'
import type { StopDetail, StopId } from '../../domain/timetable'
import type { TimetableGateway } from '../ports'
import { NotFoundError } from '../errors'
import { authorize } from '../policy'

export const getStop =
  (deps: { timetable: TimetableGateway }) =>
  async (actor: Actor, input: { id: StopId }): Promise<StopDetail> => {
    authorize(actor, 'timetable:read')
    const stop = await deps.timetable.getStop(input.id)
    if (!stop) throw new NotFoundError('stop')
    return stop
  }
