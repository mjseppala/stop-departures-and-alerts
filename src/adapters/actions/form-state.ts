import { z } from 'zod'
import { ForbiddenError, NotFoundError, RateLimitedError, UnauthenticatedError, UpstreamUnavailableError } from '../../application/errors'
import { DomainError } from '../../domain/errors'

/** What a Server Action returns to its form (useActionState): messages, field errors and the values to keep. */
export interface FormState {
  status: 'idle' | 'error' | 'ok'
  message?: string
  fieldErrors?: Record<string, string[]>
  values?: Record<string, string | string[]>
  /** Changes on every success, so the form can reset itself by key. */
  doneAt?: number
}

export const IDLE: FormState = { status: 'idle' }
export const GENERIC_FORM_ERROR = 'Something went wrong. Please try again.'

export type ActionOutcome<T> = { kind: 'ok'; value: T } | { kind: 'state'; state: FormState } | { kind: 'sign-in' }

export function invalidForm(error: z.ZodError, values: FormState['values']): FormState {
  return { status: 'error', message: 'Check the fields marked below.', fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[]>, values }
}

/** The Server Action column of the error table in docs/architecture.md. */
export async function runAction<T>(fn: () => Promise<T>, values: FormState['values'], log: (e: unknown) => void): Promise<ActionOutcome<T>> {
  try {
    return { kind: 'ok', value: await fn() }
  } catch (e) {
    const error = (message: string, fieldErrors?: Record<string, string[]>): ActionOutcome<T> => ({ kind: 'state', state: { status: 'error', message, fieldErrors, values } })
    if (e instanceof UnauthenticatedError) return { kind: 'sign-in' }
    if (e instanceof DomainError) return error('Check the fields marked below.', e.field ? { [e.field]: ['This value is not accepted.'] } : undefined)
    if (e instanceof ForbiddenError) return error('You are not allowed to do this.')
    if (e instanceof NotFoundError) return error('That was not found. It may have been removed already.')
    if (e instanceof RateLimitedError) return error('Too many attempts. Wait a minute and try again.')
    if (e instanceof UpstreamUnavailableError) return error('The timetable is unavailable right now. Try again shortly.')
    log(e)
    return error(GENERIC_FORM_ERROR)
  }
}

/** FormData to the plain object a contract schema reads; Next's own $ACTION_ fields are left out. */
export function formValues(fd: FormData, lists: readonly string[] = []): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {}
  for (const key of new Set(fd.keys())) {
    if (key.startsWith('$ACTION')) continue
    out[key] = lists.includes(key) ? fd.getAll(key).map(String) : String(fd.get(key) ?? '')
  }
  for (const key of lists) out[key] ??= []
  return out
}

/** Values safe to send back into the form: never a password. */
export const keepValues = (v: Record<string, string | string[]>): Record<string, string | string[]> => Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'password'))
