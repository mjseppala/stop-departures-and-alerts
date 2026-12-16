/** Errors a use case may throw. Each transport maps them in one place (see docs/architecture.md, "Errors"). */
export class UnauthenticatedError extends Error {
  constructor() {
    super('UNAUTHENTICATED')
    this.name = 'UnauthenticatedError'
  }
}

export class ForbiddenError extends Error {
  constructor() {
    super('FORBIDDEN')
    this.name = 'ForbiddenError'
  }
}

/** Also used for objects that exist but belong to someone else (TM-I-01: 404, not 403). */
export class NotFoundError extends Error {
  constructor(readonly resource: string) {
    super('NOT_FOUND')
    this.name = 'NotFoundError'
  }
}

export class UpstreamUnavailableError extends Error {
  constructor(readonly reason: string) {
    super('UPSTREAM_UNAVAILABLE')
    this.name = 'UpstreamUnavailableError'
  }
}

export class RateLimitedError extends Error {
  constructor() {
    super('RATE_LIMITED')
    this.name = 'RateLimitedError'
  }
}
