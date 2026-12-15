// Scheduled by EventBridge: deletes notices whose end time has passed. Reads only the notice index.
import { DeleteItemCommand, DynamoDBClient, QueryCommand, type QueryCommandOutput } from '@aws-sdk/client-dynamodb'
import { NOTICES_PARTITION } from '../../src/adapters/repositories/notice-item'
import { log as jsonLog, requireEnv, type Db, type Log } from './runtime'

export interface ExpireDeps {
  readonly db: Db
  readonly tableName: string
  readonly indexName: string
  readonly now: () => number
  readonly log?: Log
}

export function createExpireHandler({ db, tableName, indexName, now, log = jsonLog }: ExpireDeps) {
  return async (): Promise<{ deleted: number }> => {
    const at = now()
    let deleted = 0
    let startKey: QueryCommandOutput['LastEvaluatedKey']
    do {
      const page = (await db.send(
        new QueryCommand({
          TableName: tableName,
          IndexName: indexName,
          KeyConditionExpression: 'gsi1pk = :p',
          FilterExpression: 'endsAt <= :now',
          ExpressionAttributeValues: { ':p': { S: NOTICES_PARTITION }, ':now': { N: String(at) } },
          ProjectionExpression: 'pk, sk',
          ExclusiveStartKey: startKey,
        }),
      )) as QueryCommandOutput
      for (const item of page.Items ?? []) {
        if (!item.pk || !item.sk) continue
        await db.send(new DeleteItemCommand({ TableName: tableName, Key: { pk: item.pk, sk: item.sk } }))
        deleted++
      }
      startKey = page.LastEvaluatedKey
    } while (startKey)
    log('info', 'notices.expired', { deleted })
    return { deleted }
  }
}

let live: ReturnType<typeof createExpireHandler> | undefined

/** Lambda entry point; configuration is read on the first invocation. */
export const handler = (): Promise<{ deleted: number }> =>
  (live ??= createExpireHandler({
    db: new DynamoDBClient({}),
    tableName: requireEnv('TABLE_NAME'),
    indexName: requireEnv('INDEX_NAME'),
    now: Date.now,
  }))()
