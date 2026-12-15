import { GetItemCommand, QueryCommand, type DynamoDBClient, type QueryCommandOutput } from '@aws-sdk/client-dynamodb'
import type { NoticeRepository, Page, PageRequest } from '../../application/ports'
import type { Notice } from '../../domain/notice'
import type { RouteId } from '../../domain/timetable'
import { DomainError } from '../../domain/errors'
import { decodeCursor, encodeCursor } from './cursor'
import { fromNoticeItem, NOTICE_INDEX, noticeKey, NOTICES_PARTITION, type Item } from './notice-item'

const KEY_FIELDS = ['pk', 'sk', 'gsi1pk', 'gsi1sk'] as const
const QUERY_PAGE = 100

/** The cursor is the index key of the last notice returned; validated field by field on the way back in. */
function keyFromCursor(after: string): Item {
  const value = decodeCursor(after)
  const fields = Object.keys(value)
  const s = (name: string): string | undefined => {
    const v = value[name] as { S?: unknown } | undefined
    return typeof v === 'object' && v !== null && typeof v.S === 'string' ? v.S : undefined
  }
  const [pk, sk, gsi1pk, gsi1sk] = KEY_FIELDS.map(s)
  if (
    fields.length !== KEY_FIELDS.length ||
    !pk?.startsWith('NOTICE#') ||
    sk !== 'NOTICE' ||
    gsi1pk !== NOTICES_PARTITION ||
    gsi1sk === undefined ||
    !/^\d{15}#[A-Za-z0-9_-]{1,64}$/.test(gsi1sk)
  ) {
    throw new DomainError('INVALID_INPUT', 'after')
  }
  return { pk: { S: pk }, sk: { S: sk }, gsi1pk: { S: gsi1pk }, gsi1sk: { S: gsi1sk } }
}

const cursorOf = (item: Item): string => encodeCursor(Object.fromEntries(KEY_FIELDS.map((k) => [k, item[k]])))

export class DynamoDbNoticeRepository implements NoticeRepository {
  constructor(
    private readonly db: DynamoDBClient,
    private readonly tableName: string,
  ) {}

  async listActive(now: number, filter: { routeId?: RouteId }, page: PageRequest): Promise<Page<Notice>> {
    const values: Item = { ':p': { S: NOTICES_PARTITION }, ':now': { N: String(now) } }
    let condition = 'startsAt <= :now AND endsAt > :now'
    if (filter.routeId !== undefined) {
      condition += ' AND contains(routeIds, :route)'
      values[':route'] = { S: filter.routeId }
    }
    const found: Item[] = []
    let hasNextPage = false
    let startKey: QueryCommandOutput['LastEvaluatedKey'] = page.after === undefined ? undefined : keyFromCursor(page.after)
    // A filter applies after DynamoDB reads a page, so keep reading until one more match than asked for proves
    // there is a next page, or the index ends.
    do {
      const out = await this.db.send(
        new QueryCommand({
          TableName: this.tableName,
          IndexName: NOTICE_INDEX,
          KeyConditionExpression: 'gsi1pk = :p',
          FilterExpression: condition,
          ExpressionAttributeValues: values,
          ScanIndexForward: false,
          ExclusiveStartKey: startKey,
          Limit: QUERY_PAGE,
        }),
      )
      for (const item of out.Items ?? []) {
        if (found.length === page.first) {
          hasNextPage = true
          break
        }
        found.push(item)
      }
      startKey = out.LastEvaluatedKey
    } while (!hasNextPage && startKey)
    const last = found.at(-1)
    return { items: found.map(fromNoticeItem), endCursor: last ? cursorOf(last) : null, hasNextPage }
  }

  async get(id: string): Promise<Notice | null> {
    const out = await this.db.send(new GetItemCommand({ TableName: this.tableName, Key: noticeKey(id) }))
    return out.Item ? fromNoticeItem(out.Item) : null
  }
}
