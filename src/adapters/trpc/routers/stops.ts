import { z } from 'zod'
import { SearchStopsInput } from '../../contracts/schemas'
import { StopPageVM } from '../../contracts/view-models'
import { presentPage, presentStopSummary } from '../../presenters/presenters'
import { publicProcedure, router } from '../init'

export const stopsRouter = router({
  /** Cursor-paged search by name, for the search box as you type. */
  search: publicProcedure
    // useInfiniteQuery adds the paging direction to the input; it is accepted and ignored (forward only).
    .input(SearchStopsInput.extend({ direction: z.enum(['forward', 'backward']).optional() }))
    .output(StopPageVM)
    .query(async ({ ctx, input }) => presentPage(await ctx.useCases.searchStops(ctx.actor, { name: input.name, first: input.limit, after: input.cursor }), presentStopSummary)),
})
