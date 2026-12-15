import { buildOpenApiDocument } from '@/adapters/rest/openapi'

/** The same document as openapi/openapi.json, built from the same schemas; prerendered at build. */
export function GET() {
  return Response.json(buildOpenApiDocument(), { headers: { 'cache-control': 'public, max-age=300' } })
}
