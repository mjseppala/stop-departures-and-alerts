import { createToken } from '@/adapters/rest/handlers'
import { restRoute } from '@/main/rest'

export const POST = restRoute(createToken)
