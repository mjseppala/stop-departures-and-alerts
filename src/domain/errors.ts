export type DomainErrorCode = 'INVALID_NOTICE' | 'INVALID_INPUT'

/** An expected rule violation; `field` names what was wrong, never echoes the value. */
export class DomainError extends Error {
  constructor(
    readonly code: DomainErrorCode,
    readonly field?: string,
  ) {
    super(field ? `${code}: ${field}` : code)
    this.name = 'DomainError'
  }
}
