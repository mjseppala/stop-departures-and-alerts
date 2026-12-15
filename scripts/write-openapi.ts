/** Writes the OpenAPI document built from the Zod contracts. Usage: tsx scripts/write-openapi.ts [out-file] */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { buildOpenApiDocument } from '../src/adapters/rest/openapi'

const out = process.argv[2] ?? 'openapi/openapi.json'
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, `${JSON.stringify(buildOpenApiDocument(), null, 2)}\n`)
console.log(`wrote ${out}`)
