import { z } from 'zod'
import { SessionVM } from '../../contracts/view-models'
import { publicProcedure, router } from '../init'

export const sessionRouter = router({
  /** Who the session cookie says the caller is, for the header's Sign in / Sign out link. Reads no store. */
  me: publicProcedure
    .input(z.strictObject({}).optional())
    .output(SessionVM)
    .query(({ ctx }) => (ctx.actor.kind === 'user' ? { signedIn: true as const, name: ctx.actor.userId, role: ctx.actor.role } : { signedIn: false as const })),
})
