// Fails when openapi/openapi.json or src/clients/rest/schema.d.ts is not what the Zod contracts generate today.
// Regenerates both into a temporary folder and compares bytes; needs no git (it runs in the dev image).
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const tmp = mkdtempSync(join(tmpdir(), 'openapi-check-'))
const bin = (name) => join('node_modules', '.bin', name)
try {
  const doc = join(tmp, 'openapi.json')
  const types = join(tmp, 'schema.d.ts')
  execFileSync(bin('tsx'), ['scripts/write-openapi.ts', doc], { stdio: 'ignore' })
  execFileSync(bin('openapi-typescript'), [doc, '-o', types], { stdio: 'ignore' })
  const pairs = [
    ['openapi/openapi.json', doc],
    ['src/clients/rest/schema.d.ts', types],
  ]
  const differ = pairs.filter(([committed, fresh]) => {
    try {
      return !readFileSync(committed).equals(readFileSync(fresh))
    } catch {
      return true
    }
  })
  if (differ.length > 0) {
    console.error(`OpenAPI drift: ${differ.map(([f]) => f).join(', ')} differ from what the contracts generate. Run: npm run openapi`)
    process.exitCode = 1
  } else {
    console.log('OpenAPI document and generated client types are up to date.')
  }
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
