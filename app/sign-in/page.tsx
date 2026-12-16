import type { Metadata } from 'next'
import { Suspense } from 'react'
import { safeNextPath } from '@/adapters/contracts/schemas'
import { getActor } from '@/main/request'
import { SignInForm } from '@/ui/forms'
import { signIn, signOut } from '../_actions/session'

export const metadata: Metadata = { title: 'Sign in', robots: { index: false } }

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export default function SignInPage({ searchParams }: Props) {
  return (
    <>
      <h1>Sign in</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <SignIn searchParams={searchParams} />
      </Suspense>
    </>
  )
}

async function SignIn({ searchParams }: Props) {
  const next = safeNextPath((await searchParams).next)
  const actor = await getActor()
  if (actor.kind === 'user') {
    return (
      <div className="card narrow">
        <p>
          You are signed in as <strong>{actor.userId}</strong> ({actor.role}).
        </p>
        <form action={signOut}>
          <button type="submit">Sign out</button>
        </form>
      </div>
    )
  }
  return (
    <div className="card narrow">
      <p className="muted">This demonstration has three accounts whose passwords are generated for each run.</p>
      <SignInForm action={signIn} next={next} />
    </div>
  )
}
