import { deleteFavourite, putFavourite } from '@/adapters/rest/handlers'
import { restRoute } from '@/main/rest'

export const PUT = restRoute(putFavourite)
export const DELETE = restRoute(deleteFavourite)
