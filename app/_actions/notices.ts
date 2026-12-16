'use server'
import { redirect } from 'next/navigation'
import { formValues, invalidForm, runAction, type FormState } from '@/adapters/actions/form-state'
import { NoticeForm } from '@/adapters/contracts/schemas'
import { actionContext } from '@/main/actions'

/** The use case decides who may publish (TM-E-01); the page only chose what to show. */
export async function publishNotice(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ['routeIds'])
  const parsed = NoticeForm.safeParse(values)
  if (!parsed.success) return invalidForm(parsed.error, values)
  const { app, actor, log } = await actionContext('publishNotice')
  const out = await runAction(() => app.useCases.publishNotice(actor, { draft: parsed.data }), values, log)
  if (out.kind === 'sign-in') redirect('/sign-in?next=%2Foperator%2Fnotices')
  if (out.kind === 'state') return out.state
  return { status: 'ok', message: 'Notice queued; it appears within a few seconds.', doneAt: Date.now() }
}
