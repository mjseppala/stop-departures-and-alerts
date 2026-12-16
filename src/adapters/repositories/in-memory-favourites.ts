import type { FavouriteRepository } from '../../application/ports'
import type { FavouriteStop } from '../../domain/actor'

/** Test and local fake of FavouriteRepository; behaves as the DynamoDB adapter does (see the contract test). */
export class InMemoryFavouriteRepository implements FavouriteRepository {
  private readonly rows = new Map<string, Map<string, FavouriteStop>>()

  async list(userId: string): Promise<readonly FavouriteStop[]> {
    return [...(this.rows.get(userId)?.values() ?? [])].sort((a, b) => (a.stopId < b.stopId ? -1 : a.stopId > b.stopId ? 1 : 0))
  }

  async add(fav: FavouriteStop): Promise<void> {
    const mine = this.rows.get(fav.userId) ?? new Map<string, FavouriteStop>()
    mine.set(fav.stopId, { ...fav })
    this.rows.set(fav.userId, mine)
  }

  async remove(userId: string, stopId: string): Promise<boolean> {
    return this.rows.get(userId)?.delete(stopId) ?? false
  }
}
