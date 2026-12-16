'use server'
import { redirect } from 'next/navigation'
import { formValues, invalidForm, runAction, type FormState } from '@/adapters/actions/form-state'
import { StopIdInput } from '@/adapters/contracts/schemas'
import { actionContext } from '@/main/actions'

export async function saveStop(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData)
  const parsed = StopIdInput.safeParse({ stopId: values.stopId })
  if (!parsed.success) return invalidForm(parsed.error, values)
  const { app, actor, log } = await actionContext('saveStop')
  const out = await runAction(() => app.useCases.addFavourite(actor, parsed.data), values, log)
  if (out.kind === 'sign-in') redirect(`/sign-in?next=${encodeURIComponent(`/stops/${parsed.data.stopId}/departures`)}`)
  if (out.kind === 'state') return out.state
  return { status: 'ok', message: 'Saved.', doneAt: Date.now() }
}

/** A plain form action: whatever happened, /saved is shown again and lists what is really stored. */
export async function removeStop(formData: FormData): Promise<void> {
  const parsed = StopIdInput.safeParse({ stopId: formData.get('stopId') })
  if (!parsed.success) redirect('/saved')
  const { app, actor, log } = await actionContext('removeStop')
  const out = await runAction(() => app.useCases.removeFavourite(actor, parsed.data), {}, log)
  if (out.kind === 'sign-in') redirect('/sign-in?next=%2Fsaved')
  redirect('/saved')
}
