import { z } from 'zod'
import { StopIdInput } from '../../contracts/schemas'
import { SavedStopVM } from '../../contracts/view-models'
import { presentSavedStop } from '../../presenters/presenters'
import { protectedProcedure, router } from '../init'

const Ok = z.object({ ok: z.literal(true) })

/** The caller's own saved stops. No input names a user: the user is the session's (TM-I-01). */
export const favouritesRouter = router({
  list: protectedProcedure
    .input(z.strictObject({}).optional())
    .output(z.array(SavedStopVM))
    .query(async ({ ctx }) => (await ctx.useCases.listFavourites(ctx.actor)).map(presentSavedStop)),
  add: protectedProcedure
    .input(StopIdInput)
    .output(Ok)
    .mutation(async ({ ctx, input }) => {
      await ctx.useCases.addFavourite(ctx.actor, { stopId: input.stopId })
      return { ok: true as const }
    }),
  remove: protectedProcedure
    .input(StopIdInput)
    .output(Ok)
    .mutation(async ({ ctx, input }) => {
      await ctx.useCases.removeFavourite(ctx.actor, { stopId: input.stopId })
      return { ok: true as const }
    }),
})
