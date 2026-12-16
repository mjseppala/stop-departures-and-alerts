import { DomainError } from '../../domain/errors'

/**
 * Opaque page cursors: base64url of a small JSON object. A cursor comes back from the client, so it is
 * validated before use; anything malformed is invalid input on the field `after`.
 */
const MAX_CURSOR_LENGTH = 512

export const encodeCursor = (value: Record<string, unknown>): string => Buffer.from(JSON.stringify(value)).toString('base64url')

export function decodeCursor(cursor: string): Record<string, unknown> {
  if (cursor.length === 0 || cursor.length > MAX_CURSOR_LENGTH || !/^[A-Za-z0-9_-]+$/.test(cursor)) throw new DomainError('INVALID_INPUT', 'after')
  try {
    const value: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) return value as Record<string, unknown>
  } catch {
    // fall through to the one error below
  }
  throw new DomainError('INVALID_INPUT', 'after')
}
