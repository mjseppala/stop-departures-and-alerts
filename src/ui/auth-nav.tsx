'use client'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useTRPC } from './trpc/client'

/** Sign in or Sign out in the header. A client component, so the prerendered pages stay the same for everyone. */
export function AuthNav({ signOut }: { signOut: () => Promise<void> }) {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const me = useQuery(trpc.session.me.queryOptions())
  if (me.data?.signedIn) {
    return (
      // The header outlives the redirect after signing out: show the signed-out state at once.
      <form action={signOut} onSubmit={() => queryClient.setQueryData(trpc.session.me.queryKey(), { signedIn: false })} className="nav-form">
        <span className="nav-user">{me.data.name}</span>
        <button type="submit" className="link-button">
          Sign out
        </button>
      </form>
    )
  }
  return <Link href="/sign-in">Sign in</Link>
}
