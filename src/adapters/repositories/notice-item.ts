import type { AttributeValue } from '@aws-sdk/client-dynamodb'
import { NOTICE_SEVERITIES, type Notice, type NoticeSeverity } from '../../domain/notice'

/**
 * How a notice is stored in the single table `sda-app` (shared with functions/notices):
 * pk NOTICE#<id>, sk NOTICE; listed newest first through gsi1 (gsi1pk NOTICES, gsi1sk <publishedAt, 15 digits>#<id>);
 * expiresAt (epoch seconds, one day after the end) lets DynamoDB TTL remove what the expiry function missed.
 */
export type Item = Record<string, AttributeValue>

export const NOTICE_INDEX = 'gsi1'
export const NOTICES_PARTITION = 'NOTICES'
const DAY_SECONDS = 86_400

export const noticeKey = (id: string): Item => ({ pk: { S: `NOTICE#${id}` }, sk: { S: 'NOTICE' } })

export function toNoticeItem(n: Notice): Item {
  return {
    ...noticeKey(n.id),
    id: { S: n.id },
    routeIds: { L: n.routeIds.map((r) => ({ S: r })) },
    headline: { S: n.headline },
    description: { S: n.description },
    severity: { S: n.severity },
    startsAt: { N: String(n.startsAt) },
    endsAt: { N: String(n.endsAt) },
    publishedBy: { S: n.publishedBy },
    publishedAt: { N: String(n.publishedAt) },
    gsi1pk: { S: NOTICES_PARTITION },
    gsi1sk: { S: `${String(n.publishedAt).padStart(15, '0')}#${n.id}` },
    expiresAt: { N: String(Math.floor(n.endsAt / 1000) + DAY_SECONDS) },
  }
}

const str = (item: Item, name: string): string => {
  const v = item[name]?.S
  if (v === undefined) throw new Error(`Stored notice lacks ${name}`)
  return v
}

const num = (item: Item, name: string): number => {
  const v = Number(item[name]?.N)
  if (!Number.isSafeInteger(v)) throw new Error(`Stored notice lacks ${name}`)
  return v
}

export function fromNoticeItem(item: Item): Notice {
  const severity = str(item, 'severity')
  if (!NOTICE_SEVERITIES.includes(severity as NoticeSeverity)) throw new Error('Stored notice has an unknown severity')
  return {
    id: str(item, 'id'),
    routeIds: (item.routeIds?.L ?? []).map((r) => r.S ?? ''),
    headline: str(item, 'headline'),
    description: str(item, 'description'),
    severity: severity as NoticeSeverity,
    startsAt: num(item, 'startsAt'),
    endsAt: num(item, 'endsAt'),
    publishedBy: str(item, 'publishedBy'),
    publishedAt: num(item, 'publishedAt'),
  }
}
