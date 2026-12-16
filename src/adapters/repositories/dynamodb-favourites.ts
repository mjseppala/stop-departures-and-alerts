import { DeleteItemCommand, PutItemCommand, QueryCommand, type DynamoDBClient, type QueryCommandOutput } from '@aws-sdk/client-dynamodb'
import type { FavouriteRepository } from '../../application/ports'
import type { FavouriteStop } from '../../domain/actor'
import type { Item } from './notice-item'

// Favourites in the single table: pk USER#<userId>, sk FAV#<stopId>. Keyed by the caller's id, so one user's
// query can never reach another user's rows (TM-I-01).
const key = (userId: string, stopId: string): Item => ({ pk: { S: `USER#${userId}` }, sk: { S: `FAV#${stopId}` } })

export class DynamoDbFavouriteRepository implements FavouriteRepository {
  constructor(
    private readonly db: DynamoDBClient,
    private readonly tableName: string,
  ) {}

  /** In stop id order (the sort key). */
  async list(userId: string): Promise<readonly FavouriteStop[]> {
    const favourites: FavouriteStop[] = []
    let startKey: QueryCommandOutput['LastEvaluatedKey']
    do {
      const page = await this.db.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: 'pk = :pk AND begins_with(sk, :fav)',
          ExpressionAttributeValues: { ':pk': { S: `USER#${userId}` }, ':fav': { S: 'FAV#' } },
          ExclusiveStartKey: startKey,
        }),
      )
      for (const item of page.Items ?? []) {
        const stopId = item.stopId?.S
        const savedAt = Number(item.savedAt?.N)
        if (stopId === undefined || !Number.isSafeInteger(savedAt)) throw new Error('Stored favourite is malformed')
        favourites.push({ userId, stopId, savedAt })
      }
      startKey = page.LastEvaluatedKey
    } while (startKey)
    return favourites
  }

  /** Saving a stop again replaces the row: still one favourite per stop. */
  async add(fav: FavouriteStop): Promise<void> {
    await this.db.send(
      new PutItemCommand({
        TableName: this.tableName,
        Item: { ...key(fav.userId, fav.stopId), stopId: { S: fav.stopId }, savedAt: { N: String(fav.savedAt) } },
      }),
    )
  }

  async remove(userId: string, stopId: string): Promise<boolean> {
    const out = await this.db.send(new DeleteItemCommand({ TableName: this.tableName, Key: key(userId, stopId), ReturnValues: 'ALL_OLD' }))
    return out.Attributes !== undefined
  }
}
