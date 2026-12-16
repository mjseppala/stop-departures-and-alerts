import { listNotices, publishNotice } from '@/adapters/rest/handlers'
import { restRoute } from '@/main/rest'

export const GET = restRoute(listNotices)
export const POST = restRoute(publishNotice)
