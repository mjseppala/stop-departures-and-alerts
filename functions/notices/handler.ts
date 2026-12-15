// Queue consumer of the notice path (TM-T-02): validates every message by hand (no Zod, to keep the bundle
// small for the emulator's QuickJS runtime), writes each notice once, reports the rest for the dead-letter queue.
import { DynamoDBClient, PutItemCommand } from '@aws-sdk/client-dynamodb'
import { checkNoticeDraft, NOTICE_SEVERITIES, type Notice, type NoticeSeverity } from '../../src/domain/notice'
import { toNoticeItem } from '../../src/adapters/repositories/notice-item'
import { log as jsonLog, requireEnv, type Db, type Log } from './runtime'

export interface SqsEvent {
  readonly Records: readonly { readonly messageId: string; readonly body: string }[]
}

export interface BatchResponse {
  batchItemFailures: { itemIdentifier: string }[]
}

const MAX_BODY_BYTES = 16 * 1024
const ID = /^[A-Za-z0-9_-]{1,64}$/
const KEYS = ['id', 'routeIds', 'headline', 'description', 'severity', 'startsAt', 'endsAt', 'publishedBy', 'publishedAt']

class InvalidMessage extends Error {}

const fail = (field: string): never => {
  throw new InvalidMessage(field)
}

const text = (v: unknown, field: string, max: number): string => (typeof v === 'string' && v.length <= max ? v : fail(field))
const time = (v: unknown, field: string): number => (Number.isSafeInteger(v) && (v as number) > 0 ? (v as number) : fail(field))

/** Parses one message body into a notice, or throws with the name of the first bad field. */
export function parseNoticeMessage(body: string, knownRoutes: ReadonlySet<string>): Notice {
  if (new TextEncoder().encode(body).length > MAX_BODY_BYTES) fail('body')
  let raw: unknown
  try {
    raw = JSON.parse(body)
  } catch {
    return fail('json')
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return fail('json')
  const m = raw as Record<string, unknown>
  const extra = Object.keys(m).find((k) => !KEYS.includes(k))
  if (extra !== undefined) fail('unknown field')

  const id = text(m.id, 'id', 64)
  if (!ID.test(id)) fail('id')
  if (!Array.isArray(m.routeIds) || m.routeIds.length > 10) fail('routeIds')
  const routeIds = (m.routeIds as unknown[]).map((r) => text(r, 'routeIds', 64))
  const severity = text(m.severity, 'severity', 16)
  if (!NOTICE_SEVERITIES.includes(severity as NoticeSeverity)) fail('severity')
  const notice: Notice = {
    id,
    routeIds,
    // Generous caps before the domain rule runs, so a huge string is refused without trimming it first.
    headline: text(m.headline, 'headline', 1000),
    description: text(m.description, 'description', 4000),
    severity: severity as NoticeSeverity,
    startsAt: time(m.startsAt, 'startsAt'),
    endsAt: time(m.endsAt, 'endsAt'),
    publishedBy: text(m.publishedBy, 'publishedBy', 64),
    publishedAt: time(m.publishedAt, 'publishedAt'),
  }
  if (notice.publishedBy.length === 0) fail('publishedBy')
  try {
    checkNoticeDraft(notice, knownRoutes)
  } catch (e) {
    // DomainError names the field (headline, routeIds, endsAt, ...), never the value.
    fail(e instanceof Error ? e.message : 'rule')
  }
  return notice
}

export interface IngestDeps {
  readonly db: Db
  readonly tableName: string
  readonly knownRoutes: ReadonlySet<string>
  readonly log?: Log
}

export function createIngestHandler({ db, tableName, knownRoutes, log = jsonLog }: IngestDeps) {
  return async (event: SqsEvent): Promise<BatchResponse> => {
    const batchItemFailures: { itemIdentifier: string }[] = []
    for (const record of event.Records) {
      let notice: Notice
      try {
        notice = parseNoticeMessage(record.body, knownRoutes)
      } catch (e) {
        log('warn', 'notice.rejected', { messageId: record.messageId, reason: e instanceof InvalidMessage ? e.message : 'unexpected' })
        batchItemFailures.push({ itemIdentifier: record.messageId })
        continue
      }
      try {
        // The id is derived from the idempotency key upstream, so a repeated message hits the condition.
        await db.send(new PutItemCommand({ TableName: tableName, Item: toNoticeItem(notice), ConditionExpression: 'attribute_not_exists(pk)' }))
        log('info', 'notice.written', { noticeId: notice.id })
      } catch (e) {
        const name = e instanceof Error ? e.name : 'unknown'
        if (name === 'ConditionalCheckFailedException') {
          log('info', 'notice.duplicate', { noticeId: notice.id })
          continue
        }
        log('error', 'notice.write_failed', { noticeId: notice.id, error: name })
        batchItemFailures.push({ itemIdentifier: record.messageId })
      }
    }
    return { batchItemFailures }
  }
}

let live: ReturnType<typeof createIngestHandler> | undefined

/** Lambda entry point; configuration is read on the first invocation. */
export const handler = (event: SqsEvent): Promise<BatchResponse> =>
  (live ??= createIngestHandler({
    db: new DynamoDBClient({}),
    tableName: requireEnv('TABLE_NAME'),
    knownRoutes: new Set(requireEnv('KNOWN_ROUTES').split(',')),
  }))(event)
