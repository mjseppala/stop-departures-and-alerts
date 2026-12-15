import { describe, expect, it } from 'vitest'
import { PutItemCommand } from '@aws-sdk/client-dynamodb'
import { createIngestHandler, type SqsEvent } from './handler'
import type { Db } from './runtime'

const HOUR = 3_600_000
const T = Date.UTC(2026, 11, 15, 8)

const valid = {
  id: 'n-1',
  routeIds: ['HSL:1004'],
  headline: 'Track works at Lasipalatsi',
  description: 'Trams run every 10 minutes.',
  severity: 'WARNING',
  startsAt: T,
  endsAt: T + 2 * HOUR,
  publishedBy: 'operator',
  publishedAt: T,
}

/** A table that honours `attribute_not_exists(pk)` the way DynamoDB does. */
class FakeTable implements Db {
  readonly items = new Map<string, unknown>()
  readonly puts: PutItemCommand[] = []
  async send(command: object): Promise<unknown> {
    if (!(command instanceof PutItemCommand)) throw new Error('unexpected command')
    this.puts.push(command)
    const pk = command.input.Item?.pk?.S ?? ''
    if (command.input.ConditionExpression === 'attribute_not_exists(pk)' && this.items.has(pk)) {
      throw Object.assign(new Error('The conditional request failed'), { name: 'ConditionalCheckFailedException' })
    }
    this.items.set(pk, command.input.Item)
    return {}
  }
}

const event = (...bodies: string[]): SqsEvent => ({ Records: bodies.map((body, i) => ({ messageId: `m-${i}`, body })) })

function setup() {
  const table = new FakeTable()
  const logged: string[] = []
  const handler = createIngestHandler({
    db: table,
    tableName: 'sda-app',
    knownRoutes: new Set(['HSL:1004', 'HSL:1009']),
    log: (_level, name, fields) => logged.push(JSON.stringify({ name, ...fields })),
  })
  return { table, handler, logged }
}

describe('notice queue consumer', () => {
  it('writes a valid message as one item with a condition on the key', async () => {
    const { table, handler } = setup()
    const result = await handler(event(JSON.stringify(valid)))
    expect(result.batchItemFailures).toEqual([])
    expect(table.puts).toHaveLength(1)
    expect(table.puts[0]?.input).toMatchObject({
      TableName: 'sda-app',
      ConditionExpression: 'attribute_not_exists(pk)',
      Item: { pk: { S: 'NOTICE#n-1' }, sk: { S: 'NOTICE' }, gsi1pk: { S: 'NOTICES' }, expiresAt: { N: String(Math.floor((T + 2 * HOUR) / 1000) + 86_400) } },
    })
  })

  it('TM-T-02: malformed JSON is reported for the dead-letter queue and nothing is written', async () => {
    const { table, handler, logged } = setup()
    const result = await handler(event('{"id": "n-1", '))
    expect(result.batchItemFailures).toEqual([{ itemIdentifier: 'm-0' }])
    expect(table.puts).toHaveLength(0)
    expect(logged.join()).not.toContain('Lasipalatsi')
  })

  it('TM-T-02: an oversized headline is refused', async () => {
    const { table, handler } = setup()
    const result = await handler(event(JSON.stringify({ ...valid, headline: 'x'.repeat(121) })))
    expect(result.batchItemFailures).toEqual([{ itemIdentifier: 'm-0' }])
    expect(table.puts).toHaveLength(0)
  })

  it('TM-T-02: a message over 16 KiB is refused before it is parsed', async () => {
    const { table, handler } = setup()
    const result = await handler(event(JSON.stringify({ ...valid, description: 'x'.repeat(17_000) })))
    expect(result.batchItemFailures).toEqual([{ itemIdentifier: 'm-0' }])
    expect(table.puts).toHaveLength(0)
  })

  it('TM-T-02: an unknown route is refused', async () => {
    const { table, handler } = setup()
    const result = await handler(event(JSON.stringify({ ...valid, routeIds: ['HSL:9999'] })))
    expect(result.batchItemFailures).toEqual([{ itemIdentifier: 'm-0' }])
    expect(table.puts).toHaveLength(0)
  })

  it('TM-T-02: an end before the start is refused', async () => {
    const { table, handler } = setup()
    const result = await handler(event(JSON.stringify({ ...valid, endsAt: valid.startsAt - 1 })))
    expect(result.batchItemFailures).toEqual([{ itemIdentifier: 'm-0' }])
    expect(table.puts).toHaveLength(0)
  })

  it('TM-T-02: wrong types and unknown fields are refused', async () => {
    const { handler } = setup()
    const result = await handler(
      event(
        JSON.stringify({ ...valid, startsAt: String(valid.startsAt) }),
        JSON.stringify({ ...valid, severity: 'PANIC' }),
        JSON.stringify({ ...valid, admin: true }),
        JSON.stringify([valid]),
      ),
    )
    expect(result.batchItemFailures.map((f) => f.itemIdentifier)).toEqual(['m-0', 'm-1', 'm-2', 'm-3'])
  })

  it('TM-T-02: a repeated message makes one notice and is not reported as a failure', async () => {
    const { table, handler } = setup()
    const body = JSON.stringify(valid)
    const result = await handler(event(body, body))
    expect(result.batchItemFailures).toEqual([])
    expect(table.items.size).toBe(1)
  })

  it('reports only the bad record of a mixed batch', async () => {
    const { table, handler } = setup()
    const result = await handler(event(JSON.stringify(valid), 'not json', JSON.stringify({ ...valid, id: 'n-2' })))
    expect(result.batchItemFailures).toEqual([{ itemIdentifier: 'm-1' }])
    expect(table.items.size).toBe(2)
  })
})
