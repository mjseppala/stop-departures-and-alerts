import { NoticesQuery } from '../../contracts/schemas'
import { NoticePageVM } from '../../contracts/view-models'
import { lineNamesOf, presentNotice, presentPage } from '../../presenters/presenters'
import { publicProcedure, router } from '../init'

export const noticesRouter = router({
  active: publicProcedure
    .input(NoticesQuery)
    .output(NoticePageVM)
    .query(async ({ ctx, input }) => {
      const [page, routes] = await Promise.all([
        ctx.useCases.listActiveNotices(ctx.actor, { routeId: input.route, first: input.limit, after: input.cursor }),
        ctx.useCases.listRoutes(ctx.actor),
      ])
      const names = lineNamesOf(routes)
      return presentPage(page, (n) => presentNotice(n, names))
    }),
})
