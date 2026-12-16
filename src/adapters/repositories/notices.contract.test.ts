import { describe, expect, it } from 'vitest'
import { PutItemCommand } from '@aws-sdk/client-dynamodb'
import type { NoticeRepository } from '../../application/ports'
import { DomainError } from '../../domain/errors'
import type { Notice } from '../../domain/notice'
import { createDynamoDbClient } from './clients'
import { aNotice, HOUR, integration, integrationSetting, testEpoch, uniqueId } from './contract-support'
import { DynamoDbNoticeRepository } from './dynamodb-notices'
import { InMemoryNoticeStore } from './in-memory-notices'
import { toNoticeItem } from './notice-item'

interface Fixture {
  readonly repo: NoticeRepository
  seed(notices: readonly Notice[]): Promise<void>
}

function noticeRepositoryContract(make: () => Fixture) {
  async function seeded() {
    const f = make()
    const t = testEpoch()
    const active = (n: number, routeIds = ['HSL:1004']) =>
      aNotice({ id: uniqueId(`active${n}`), routeIds, startsAt: t - HOUR, endsAt: t + HOUR, publishedAt: t - 10 * HOUR + n })
    const notices = {
      older: active(1),
      middle: active(2, ['HSL:1009']),
      newest: active(3, ['HSL:1004', 'HSL:1009']),
      ended: aNotice({ id: uniqueId('ended'), startsAt: t - 2 * HOUR, endsAt: t, publishedAt: t - 10 * HOUR + 4 }),
      future: aNotice({ id: uniqueId('future'), startsAt: t + 1, endsAt: t + HOUR, publishedAt: t - 10 * HOUR + 5 }),
    }
    await f.seed(Object.values(notices))
    return { ...f, t, notices }
  }

  it('lists only the notices active at `now`, newest first', async () => {
    const { repo, t, notices } = await seeded()
    const page = await repo.listActive(t, {}, { first: 10 })
    expect(page.items.map((n) => n.id)).toEqual([notices.newest.id, notices.middle.id, notices.older.id])
    expect(page.items[0]).toEqual(notices.newest)
    expect(page.hasNextPage).toBe(false)
  })

  it('filters by route', async () => {
    const { repo, t, notices } = await seeded()
    const page = await repo.listActive(t, { routeId: 'HSL:1009' }, { first: 10 })
    expect(page.items.map((n) => n.id)).toEqual([notices.newest.id, notices.middle.id])
  })

  it('pages with an opaque cursor', async () => {
    const { repo, t, notices } = await seeded()
    const first = await repo.listActive(t, {}, { first: 2 })
    expect(first.items.map((n) => n.id)).toEqual([notices.newest.id, notices.middle.id])
    expect(first.hasNextPage).toBe(true)
    expect(first.endCursor).toEqual(expect.any(String))
    const second = await repo.listActive(t, {}, { first: 2, after: first.endCursor ?? undefined })
    expect(second.items.map((n) => n.id)).toEqual([notices.older.id])
    expect(second.hasNextPage).toBe(false)
  })

  it('refuses a cursor it did not make', async () => {
    const { repo, t } = await seeded()
    for (const after of ['not a cursor', Buffer.from('{"pk":{"S":"USER#someone"}}').toString('base64url'), 'e30']) {
      await expect(repo.listActive(t, {}, { first: 2, after })).rejects.toEqual(new DomainError('INVALID_INPUT', 'after'))
    }
  })

  it('gets one notice by id, active or not, and null for an unknown id', async () => {
    const { repo, notices } = await seeded()
    expect(await repo.get(notices.ended.id)).toEqual(notices.ended)
    expect(await repo.get(uniqueId('missing'))).toBeNull()
  })
}

describe('NoticeRepository contract: in-memory fake', () => {
  noticeRepositoryContract(() => {
    const store = new InMemoryNoticeStore()
    return { repo: store, seed: async (notices) => void (await Promise.all(notices.map((n) => store.enqueue(n)))) }
  })
})

if (integration) {
  describe('NoticeRepository contract: DynamoDB adapter on AWS Emulator', () => {
    noticeRepositoryContract(() => {
      const db = createDynamoDbClient()
      const tableName = integrationSetting('SDA_TABLE_NAME')
      return {
        repo: new DynamoDbNoticeRepository(db, tableName),
        seed: async (notices) => {
          for (const n of notices) await db.send(new PutItemCommand({ TableName: tableName, Item: toNoticeItem(n) }))
        },
      }
    })
  })
}
