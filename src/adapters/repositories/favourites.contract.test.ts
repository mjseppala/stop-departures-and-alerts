import { describe, expect, it } from 'vitest'
import type { FavouriteRepository } from '../../application/ports'
import { createDynamoDbClient } from './clients'
import { integration, integrationSetting, uniqueId } from './contract-support'
import { DynamoDbFavouriteRepository } from './dynamodb-favourites'
import { InMemoryFavouriteRepository } from './in-memory-favourites'

function favouriteRepositoryContract(make: () => FavouriteRepository) {
  it('lists what a user saved, in stop id order, and nothing of other users', async () => {
    const repo = make()
    const [a, b] = [uniqueId('user'), uniqueId('user')]
    await repo.add({ userId: a, stopId: 'HSL:1020444', savedAt: 2 })
    await repo.add({ userId: a, stopId: 'HSL:1020113', savedAt: 1 })
    await repo.add({ userId: b, stopId: 'HSL:1130446', savedAt: 3 })
    expect(await repo.list(a)).toEqual([
      { userId: a, stopId: 'HSL:1020113', savedAt: 1 },
      { userId: a, stopId: 'HSL:1020444', savedAt: 2 },
    ])
    expect(await repo.list(uniqueId('nobody'))).toEqual([])
  })

  it('saving the same stop twice keeps one favourite', async () => {
    const repo = make()
    const a = uniqueId('user')
    await repo.add({ userId: a, stopId: 'HSL:1020444', savedAt: 1 })
    await repo.add({ userId: a, stopId: 'HSL:1020444', savedAt: 5 })
    expect(await repo.list(a)).toEqual([{ userId: a, stopId: 'HSL:1020444', savedAt: 5 }])
  })

  it('TM-I-01: remove deletes only the caller’s own row and says whether there was one', async () => {
    const repo = make()
    const [a, b] = [uniqueId('user'), uniqueId('user')]
    await repo.add({ userId: a, stopId: 'HSL:1020444', savedAt: 1 })
    expect(await repo.remove(b, 'HSL:1020444')).toBe(false)
    expect(await repo.list(a)).toHaveLength(1)
    expect(await repo.remove(a, 'HSL:1020444')).toBe(true)
    expect(await repo.remove(a, 'HSL:1020444')).toBe(false)
    expect(await repo.list(a)).toEqual([])
  })
}

describe('FavouriteRepository contract: in-memory fake', () => {
  favouriteRepositoryContract(() => new InMemoryFavouriteRepository())
})

if (integration) {
  describe('FavouriteRepository contract: DynamoDB adapter on AWS Emulator', () => {
    favouriteRepositoryContract(() => new DynamoDbFavouriteRepository(createDynamoDbClient(), integrationSetting('SDA_TABLE_NAME')))
  })
}
