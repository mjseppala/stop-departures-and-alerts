import type { AuditLog } from '../../application/ports'

export type LineWriter = (line: string) => void

const stdout: LineWriter = (line) => process.stdout.write(`${line}\n`)
const SECRET_KEY = /cookie|authorization|password|passwd|secret|token/i
const MAX_STRING = 500

/** Copies a value with secret-looking keys replaced and long strings cut. CR/LF stay inside the JSON string. */
export function redact(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value
  if (value === null || typeof value !== 'object' || depth > 4) return value
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1))
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, SECRET_KEY.test(k) ? '[redacted]' : redact(v, depth + 1)]))
}

/** One JSON object per line on stdout (CloudWatch Logs in the AWS design). JSON.stringify escapes CR and LF. */
export function writeLogLine(fields: Record<string, unknown>, write: LineWriter = stdout): void {
  write(JSON.stringify(redact(fields)))
}

/** The audit trail of one request (TM-R-01): time, requestId, action, outcome, actor, target. */
export function createAuditLog(opts: { requestId: string | (() => string); now?: () => number; write?: LineWriter }): AuditLog {
  const now = opts.now ?? Date.now
  const requestId = typeof opts.requestId === 'function' ? opts.requestId : () => opts.requestId as string
  return {
    record(event) {
      writeLogLine(
        {
          type: 'audit',
          time: new Date(now()).toISOString(),
          requestId: requestId(),
          action: event.action,
          outcome: event.outcome,
          actor: event.actor,
          target: event.target ?? null,
        },
        opts.write,
      )
    },
  }
}

/** Logs an unexpected error with its stack on the server only (TM-I-05). */
export function logServerError(requestId: string, where: string, error: unknown, write: LineWriter = stdout): void {
  const e = error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : { value: String(error) }
  writeLogLine({ type: 'error', time: new Date().toISOString(), requestId, where, error: e }, write)
}
