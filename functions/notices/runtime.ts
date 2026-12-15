/** What both notice functions share: one JSON line per event, and required environment variables. */

export type Log = (level: 'info' | 'warn' | 'error', event: string, fields?: Record<string, string | number>) => void

// Fields are ids, counts and error names only: message bodies are never logged. With the function's JSON log
// format, the runtime turns the object into the "message" of a JSON line with the matching level.
export const log: Log = (level, event, fields = {}) => {
  console[level]({ event, ...fields })
}

export function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set`)
  return value
}

/** The narrow slice of DynamoDBClient the functions use, so tests can inject a fake. */
export interface Db {
  send(command: object): Promise<unknown>
}
