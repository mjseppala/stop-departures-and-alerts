import { LIMITS } from '../../contracts/limits'
import { StopIdInput } from '../../contracts/schemas'
import { BoardVM } from '../../contracts/view-models'
import { presentBoard } from '../../presenters/presenters'
import { publicProcedure, router } from '../init'

export const departuresRouter = router({
  /** The departure board of one stop, refreshed by the browser every 30 seconds. */
  byStop: publicProcedure
    .input(StopIdInput)
    .output(BoardVM)
    .query(async ({ ctx, input }) => presentBoard(await ctx.useCases.getDepartures(ctx.actor, { stopId: input.stopId, count: LIMITS.departuresDefault }))),
})
