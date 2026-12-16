import type { Actor } from '../../domain/actor'
import type { Notice } from '../../domain/notice'
import type { NoticeRepository } from '../ports'
import { NotFoundError } from '../errors'
import { authorize } from '../policy'

/** One notice by id: 404 until the notice function has written it, which is what a 202's Location promises. */
export const getNotice =
  (deps: { notices: NoticeRepository }) =>
  async (actor: Actor, input: { id: string }): Promise<Notice> => {
    authorize(actor, 'notice:read')
    const notice = await deps.notices.get(input.id)
    if (!notice) throw new NotFoundError('notice')
    return notice
  }
