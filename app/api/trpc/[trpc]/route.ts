import { trpcHandler } from '@/main/trpc'

// Queries travel as GET, mutations as POST: both are exported.
export { trpcHandler as GET, trpcHandler as POST }
