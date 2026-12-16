import type { NoticeQueue, NoticeRepository, Page, PageRequest } from '../../application/ports'
import { isActiveAt, type Notice } from '../../domain/notice'
import type { RouteId } from '../../domain/timetable'
import { DomainError } from '../../domain/errors'
import { decodeCursor, encodeCursor } from './cursor'

// Same order as the DynamoDB index: publishedAt descending, then id descending.
const sortKey = (n: Notice): string => `${String(n.publishedAt).padStart(15, '0')}#${n.id}`

/**
 * Test and local fake of the notice store. It is also the NoticeQueue: enqueue writes straight to the store,
 * once per id, as the notice function's conditional put does.
 */
export class InMemoryNoticeStore implements NoticeRepository, NoticeQueue {
  private readonly notices = new Map<string, Notice>()

  async enqueue(notice: Notice): Promise<void> {
    if (!this.notices.has(notice.id)) this.notices.set(notice.id, notice)
  }

  async get(id: string): Promise<Notice | null> {
    return this.notices.get(id) ?? null
  }

  async listActive(now: number, filter: { routeId?: RouteId }, page: PageRequest): Promise<Page<Notice>> {
    let after: string | undefined
    if (page.after !== undefined) {
      const value = decodeCursor(page.after)
      if (Object.keys(value).length !== 1 || typeof value.k !== 'string') throw new DomainError('INVALID_INPUT', 'after')
      after = value.k
    }
    const matching = [...this.notices.values()]
      .filter((n) => isActiveAt(n, now) && (filter.routeId === undefined || n.routeIds.includes(filter.routeId)))
      .filter((n) => after === undefined || sortKey(n) < after)
      .sort((a, b) => (sortKey(a) < sortKey(b) ? 1 : -1))
    const items = matching.slice(0, page.first)
    const last = items.at(-1)
    return { items, endCursor: last ? encodeCursor({ k: sortKey(last) }) : null, hasNextPage: matching.length > page.first }
  }
}
