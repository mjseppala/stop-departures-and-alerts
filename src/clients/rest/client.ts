import createClient from 'openapi-fetch'
import type { paths } from './schema'

/** Typed client of /api/v1, generated from openapi/openapi.json (npm run openapi). Used by the end-to-end tests. */
export const createRestClient = (baseUrl: string, init: { fetch?: typeof fetch; headers?: Record<string, string> } = {}) => createClient<paths>({ baseUrl, ...init })
