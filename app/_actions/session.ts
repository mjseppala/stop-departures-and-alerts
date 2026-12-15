'use server'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { formValues, invalidForm, keepValues, runAction, type FormState } from '@/adapters/actions/form-state'
import { safeNextPath, SignInInput } from '@/adapters/contracts/schemas'
import { SESSION_COOKIE, sessionCookieOptions } from '@/adapters/session/session'
import { actionContext } from '@/main/actions'
import { clientKey } from '@/main/request'

const WRONG = 'The name or password is wrong.'

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData)
  const kept = keepValues(values)
  const parsed = SignInInput.safeParse({ username: values.username, password: values.password })
  if (!parsed.success) return invalidForm(parsed.error, kept)
  const { app, log } = await actionContext('signIn')
  const key = await clientKey()
  const out = await runAction(() => app.useCases.signIn({ ...parsed.data, clientKey: key }), kept, log)
  // One text for an unknown name and a wrong password (TM-S-02).
  if (out.kind === 'sign-in') return { status: 'error', message: WRONG, values: kept }
  if (out.kind === 'state') return out.state
  ;(await cookies()).set(SESSION_COOKIE, await app.adapters.session.sign(out.value), sessionCookieOptions)
  redirect(safeNextPath(values.next))
}

export async function signOut(): Promise<void> {
  ;(await cookies()).delete({ name: SESSION_COOKIE, path: '/' })
  redirect('/')
}
