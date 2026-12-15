import { listFavourites } from '@/adapters/rest/handlers'
import { restRoute } from '@/main/rest'

export const GET = restRoute(listFavourites)
