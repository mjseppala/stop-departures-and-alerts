import { defaultShouldDehydrateQuery, QueryClient } from '@tanstack/react-query'

// From the tRPC guide "Set up with React Server Components" (https://trpc.io/docs/client/tanstack-react-query/server-components).
export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30 * 1000 },
      dehydrate: {
        // Pending queries are sent too, so a prefetch started on the server streams to the browser.
        shouldDehydrateQuery: (query) => defaultShouldDehydrateQuery(query) || query.state.status === 'pending',
        // The server's error formatter already removed anything internal (TM-I-05).
        shouldRedactErrors: () => false,
      },
    },
  })
}
