import { z } from 'zod'
import { createDocument, type ZodOpenApiOperationObject, type ZodOpenApiResponsesObject } from 'zod-openapi'
import { LIMITS } from '../contracts/limits'
import { NoticeDraftBody, NoticeId, NoticesQuery, SearchStopsInput, StopId, TokenRequest } from '../contracts/schemas'
import { BoardVM, NoticePageVM, NoticeVM, SavedStopVM, StopPageVM, StopVM } from '../contracts/view-models'

const Meta = z.object({ attribution: z.string(), retrievedAt: z.string() }).meta({ id: 'Meta', description: 'Data credit and when the data was read' })
const envelope = <T extends z.ZodType>(data: T) => z.object({ data, meta: Meta })

const Problem = z
  .object({
    type: z.string(),
    title: z.string(),
    status: z.number().int(),
    detail: z.string(),
    errors: z.record(z.string(), z.array(z.string())).optional(),
  })
  .meta({ id: 'Problem', description: 'RFC 9457 problem details' })

const problemJson = (description: string) => ({ description, content: { 'application/problem+json': { schema: Problem } } })
const ok = (schema: z.ZodType, description = 'OK'): ZodOpenApiResponsesObject => ({ '200': { description, content: { 'application/json': { schema } } } })

const common: ZodOpenApiResponsesObject = { '400': problemJson('Invalid input'), '500': problemJson('Unexpected error; generic detail') }
const timetable: ZodOpenApiResponsesObject = { ...common, '503': problemJson('The timetable upstream is unavailable') }
const bearer = [{ bearerAuth: [] }]
const stopPath = { path: z.object({ id: StopId }) }
const favouritePath = { path: z.object({ stopId: StopId }) }

const op = (o: ZodOpenApiOperationObject): ZodOpenApiOperationObject => o

/** OpenAPI 3.1 built from the same Zod schemas the handlers validate with. */
export function buildOpenApiDocument() {
  return createDocument({
    openapi: '3.1.0',
    info: {
      title: 'Tram stop departures API',
      version: '1.0.0',
      description: `Public API of a demonstration project. Timetable reads are cacheable for 30 seconds; anything personal is private, no-store. Page size at most ${LIMITS.pageMax}, request bodies at most ${LIMITS.bodyMaxBytes} bytes. Not affiliated with any transport operator.`,
    },
    servers: [{ url: '/' }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Token from POST /api/v1/tokens' },
        revalidateSecret: { type: 'http', scheme: 'bearer', description: 'The deployment shared secret' },
      },
    },
    paths: {
      '/api/v1/stops': {
        get: op({ operationId: 'searchStops', summary: 'Search stops by name', requestParams: { query: SearchStopsInput }, responses: { ...ok(envelope(StopPageVM)), ...timetable } }),
      },
      '/api/v1/stops/{id}': {
        get: op({ operationId: 'getStop', summary: 'One stop with its lines', requestParams: stopPath, responses: { ...ok(envelope(StopVM)), '404': problemJson('No such stop'), ...timetable } }),
      },
      '/api/v1/stops/{id}/departures': {
        get: op({
          operationId: 'getDepartures',
          summary: 'Next departures of a stop and the active notices of its lines (real time simulated)',
          requestParams: stopPath,
          responses: { ...ok(envelope(BoardVM)), '404': problemJson('No such stop'), ...timetable },
        }),
      },
      '/api/v1/notices': {
        get: op({ operationId: 'listNotices', summary: 'Active disruption notices, newest first', requestParams: { query: NoticesQuery }, responses: { ...ok(envelope(NoticePageVM)), ...common } }),
        post: op({
          operationId: 'publishNotice',
          summary: 'Queue a disruption notice (operators)',
          security: bearer,
          requestParams: { header: z.object({ 'Idempotency-Key': z.string().regex(/^[A-Za-z0-9_-]{1,100}$/).meta({ description: 'Draft standard; the same key replays the same id' }) }) },
          requestBody: { content: { 'application/json': { schema: NoticeDraftBody } } },
          responses: {
            '202': {
              description: 'Queued; the notice appears within seconds at the Location',
              headers: z.object({ Location: z.string() }),
              content: { 'application/json': { schema: z.object({ id: z.string(), status: z.literal('queued') }) } },
            },
            '401': problemJson('No valid bearer token'),
            '403': problemJson('Not an operator'),
            '413': problemJson('Body too large'),
            '415': problemJson('Not JSON'),
            '422': problemJson('Breaks a notice rule (unknown line, window over a week)'),
            ...common,
          },
        }),
      },
      '/api/v1/notices/{id}': {
        get: op({ operationId: 'getNotice', summary: 'One notice; 404 until the notice function has stored it', requestParams: { path: z.object({ id: NoticeId }) }, responses: { ...ok(envelope(NoticeVM)), '404': problemJson('Not stored (yet)'), ...common } }),
      },
      '/api/v1/tokens': {
        post: op({
          operationId: 'createToken',
          summary: 'Exchange a demo name and password for a bearer token (rate limited)',
          requestBody: { content: { 'application/json': { schema: TokenRequest } } },
          responses: {
            ...ok(z.object({ token: z.string(), tokenType: z.literal('Bearer'), expiresIn: z.number().int() })),
            '401': problemJson('Name or password is wrong (one answer for both)'),
            '429': problemJson('Too many attempts; see Retry-After'),
            ...common,
          },
        }),
      },
      '/api/v1/me/favourites': {
        get: op({ operationId: 'listFavourites', summary: 'Your saved stops', security: bearer, responses: { ...ok(z.object({ data: z.array(SavedStopVM) })), '401': problemJson('No valid bearer token'), ...common } }),
      },
      '/api/v1/me/favourites/{stopId}': {
        put: op({ operationId: 'saveFavourite', summary: 'Save a stop', security: bearer, requestParams: favouritePath, responses: { '204': { description: 'Saved' }, '401': problemJson('No valid bearer token'), '404': problemJson('No such stop'), ...common } }),
        delete: op({
          operationId: 'removeFavourite',
          summary: 'Remove one of your saved stops',
          security: bearer,
          requestParams: favouritePath,
          responses: { '204': { description: 'Removed' }, '401': problemJson('No valid bearer token'), '404': problemJson('Not one of your saved stops'), ...common },
        }),
      },
      '/api/v1/revalidate': {
        post: op({
          operationId: 'revalidateTimetable',
          summary: 'Mark the prerendered timetable pages stale (on-demand ISR)',
          security: [{ revalidateSecret: [] }],
          responses: { ...ok(z.object({ revalidated: z.literal(true), tag: z.literal('timetable') })), '401': problemJson('Wrong secret') },
        }),
      },
    },
  })
}
