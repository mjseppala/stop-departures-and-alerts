'use client'
import { useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useActionState, useEffect } from 'react'
import type { FormState } from '../adapters/actions/form-state'
import type { LineView } from '../adapters/contracts/view-models'
import { useTRPC } from './trpc/client'

type Action = (state: FormState, formData: FormData) => Promise<FormState>
const IDLE: FormState = { status: 'idle' }

const str = (s: FormState, key: string, fallback = '') => {
  const v = s.values?.[key]
  return typeof v === 'string' ? v : fallback
}

function FieldError({ id, state, name }: { id: string; state: FormState; name: string }) {
  const errors = state.fieldErrors?.[name]
  if (!errors?.length) return null
  return (
    <p id={id} className="field-error">
      {errors.join(' ')}
    </p>
  )
}

function FormMessage({ state }: { state: FormState }) {
  return (
    <p role={state.status === 'error' ? 'alert' : 'status'} className={state.status === 'error' ? 'form-error' : 'form-ok'}>
      {state.message ?? ''}
    </p>
  )
}

/** Sign in (Server Action, useActionState). Works without JavaScript; the name is kept, the password never is. */
export function SignInForm({ action, next }: { action: Action; next: string }) {
  const [state, formAction, pending] = useActionState(action, IDLE)
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  // Signing in ends in a redirect away from this form; when the form goes, the header asks again who is signed in.
  useEffect(() => () => void queryClient.invalidateQueries({ queryKey: trpc.session.me.queryKey() }), [queryClient, trpc])
  const err = (n: string) => (state.fieldErrors?.[n]?.length ? { 'aria-invalid': true, 'aria-describedby': `${n}-error` } : {})
  return (
    <form action={formAction} className="stack" noValidate>
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next} />
      <div>
        <label htmlFor="username">Name</label>
        <input id="username" name="username" autoComplete="username" required maxLength={64} defaultValue={str(state, 'username')} {...err('username')} />
        <FieldError id="username-error" state={state} name="username" />
      </div>
      <div>
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required maxLength={200} {...err('password')} />
        <FieldError id="password-error" state={state} name="password" />
      </div>
      <button type="submit" disabled={pending}>
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  )
}

/** Save this stop (Server Action). */
export function SaveStopForm({ action, stopId }: { action: Action; stopId: string }) {
  const [state, formAction, pending] = useActionState(action, IDLE)
  return (
    <form action={formAction} className="inline-form">
      <input type="hidden" name="stopId" value={stopId} />
      <button type="submit" disabled={pending}>
        Save this stop
      </button>
      <FormMessage state={state} />
      {state.status === 'ok' && <Link href="/saved">See your saved stops</Link>}
    </form>
  )
}

/** The operator's publish form. Start and end are Helsinki wall-clock times. Resets after a success. */
export function PublishNoticeForm({ action, lines, defaults }: { action: Action; lines: LineView[]; defaults: { startsAt: string; endsAt: string } }) {
  const [state, formAction, pending] = useActionState(action, IDLE)
  // A new key after each success remounts the fields with their defaults.
  return (
    <div>
      <FormMessage state={state} />
      <NoticeFields key={state.doneAt ?? 0} state={state.status === 'ok' ? IDLE : state} formAction={formAction} pending={pending} lines={lines} defaults={defaults} />
    </div>
  )
}

function NoticeFields({ state, formAction, pending, lines, defaults }: { state: FormState; formAction: (fd: FormData) => void; pending: boolean; lines: LineView[]; defaults: { startsAt: string; endsAt: string } }) {
  const chosen = new Set(Array.isArray(state.values?.routeIds) ? state.values.routeIds : [])
  const err = (n: string) => (state.fieldErrors?.[n]?.length ? { 'aria-invalid': true, 'aria-describedby': `${n}-error` } : {})
  return (
    <form action={formAction} className="stack" noValidate>
      <fieldset {...(state.fieldErrors?.routeIds?.length ? { 'aria-describedby': 'routeIds-error' } : {})}>
        <legend>Lines</legend>
        {lines.map((l) => (
          <label key={l.id} className="check">
            <input type="checkbox" name="routeIds" value={l.id} defaultChecked={chosen.has(l.id)} />{' '}
            <span>
              Line {l.shortName} <span className="muted">{l.longName}</span>
            </span>
          </label>
        ))}
        <FieldError id="routeIds-error" state={state} name="routeIds" />
      </fieldset>
      <div>
        <label htmlFor="headline">Headline</label>
        <input id="headline" name="headline" required maxLength={120} defaultValue={str(state, 'headline')} {...err('headline')} />
        <FieldError id="headline-error" state={state} name="headline" />
      </div>
      <div>
        <label htmlFor="description">Description (optional)</label>
        <textarea id="description" name="description" rows={4} maxLength={1000} defaultValue={str(state, 'description')} {...err('description')} />
        <FieldError id="description-error" state={state} name="description" />
      </div>
      <div>
        <label htmlFor="severity">Severity</label>
        <select id="severity" name="severity" defaultValue={str(state, 'severity', 'WARNING')}>
          <option value="INFO">Information</option>
          <option value="WARNING">Warning</option>
          <option value="SEVERE">Severe disruption</option>
        </select>
      </div>
      <div className="two-col">
        <div>
          <label htmlFor="startsAt">Starts (Helsinki time)</label>
          <input id="startsAt" name="startsAt" type="datetime-local" required defaultValue={str(state, 'startsAt', defaults.startsAt)} {...err('startsAt')} />
          <FieldError id="startsAt-error" state={state} name="startsAt" />
        </div>
        <div>
          <label htmlFor="endsAt">Ends (Helsinki time)</label>
          <input id="endsAt" name="endsAt" type="datetime-local" required defaultValue={str(state, 'endsAt', defaults.endsAt)} {...err('endsAt')} />
          <FieldError id="endsAt-error" state={state} name="endsAt" />
        </div>
      </div>
      <button type="submit" disabled={pending}>
        {pending ? 'Publishing…' : 'Publish notice'}
      </button>
    </form>
  )
}
