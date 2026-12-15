import { describe, expect, it } from 'vitest'
import { DeleteItemCommand, QueryCommand } from '@aws-sdk/client-dynamodb'
import { createExpireHandler } from './expire'
import type { Db } from './runtime'

describe('notice expiry', () => {
  it('queries the index for ended notices, page by page, and deletes each by its key', async () => {
    const queries: QueryCommand[] = []
    const deleted: string[] = []
    const pages = [
      { Items: [{ pk: { S: 'NOTICE#a' }, sk: { S: 'NOTICE' } }], LastEvaluatedKey: { pk: { S: 'NOTICE#a' } } },
      { Items: [{ pk: { S: 'NOTICE#b' }, sk: { S: 'NOTICE' } }] },
    ]
    const db: Db = {
      async send(command) {
        if (command instanceof QueryCommand) {
          queries.push(command)
          return pages[queries.length - 1]
        }
        if (command instanceof DeleteItemCommand) {
          deleted.push(command.input.Key?.pk?.S ?? '')
          return {}
        }
        throw new Error('unexpected command')
      },
    }
    const result = await createExpireHandler({ db, tableName: 'sda-app', indexName: 'gsi1', now: () => 1_000, log: () => {} })()
    expect(result).toEqual({ deleted: 2 })
    expect(deleted).toEqual(['NOTICE#a', 'NOTICE#b'])
    expect(queries[0]?.input).toMatchObject({ IndexName: 'gsi1', FilterExpression: 'endsAt <= :now', ExpressionAttributeValues: { ':now': { N: '1000' } } })
    expect(queries[1]?.input.ExclusiveStartKey).toEqual({ pk: { S: 'NOTICE#a' } })
  })
})
