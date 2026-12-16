import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { files, register, ROOT, threatModel } from './threat-model'

/** Every threat the register says is mitigated is cited by a test, and every proof file it names exists. */

const threats = register(threatModel())

/** Threat ids cited in test titles (Vitest, Playwright) and in terraform test run names or comments. */
function citedIds(): Set<string> {
  const ids = new Set<string>()
  const tests = [...files('.', /\.test\.tsx?$/), ...files('e2e', /\.spec\.ts$/)]
  for (const f of tests) {
    for (const m of readFileSync(f, 'utf8').matchAll(/\b(?:it|test|describe)(?:\.\w+)?\(\s*[`'"](TM-[A-Z]-\d{2})/g)) ids.add(m[1] as string)
  }
  for (const f of files('infra/tests', /\.tftest\.hcl$/)) {
    const text = readFileSync(f, 'utf8')
    for (const m of text.matchAll(/^run "tm_([a-z])_(\d{2})_/gm)) ids.add(`TM-${(m[1] as string).toUpperCase()}-${m[2]}`)
    for (const m of text.matchAll(/^#.*?\b(TM-[A-Z]-\d{2})\b/gm)) ids.add(m[1] as string)
  }
  return ids
}

describe('threat model traceability', () => {
  it('reads a register with mitigated threats', () => {
    expect(threats.length).toBeGreaterThan(10)
    expect(threats.filter((t) => t.response.startsWith('Mitigate')).length).toBeGreaterThan(10)
  })

  it('every threat has one of the four responses', () => {
    expect(threats.filter((t) => !/^(Mitigate|Eliminate|Transfer|Accept)\b/.test(t.response)).map((t) => t.id)).toEqual([])
  })

  it('every threat whose response is Mitigate is cited by id in at least one test title', () => {
    const cited = citedIds()
    const missing = threats.filter((t) => t.response.startsWith('Mitigate') && !cited.has(t.id)).map((t) => t.id)
    expect(missing).toEqual([])
  })

  it('every proof file named in the register exists', () => {
    const named = threats.flatMap((t) => [...t.proof.matchAll(/`([\w./-]+\.(?:ts|tsx|hcl|yml|mjs))`/g)].map((m) => m[1] as string))
    expect(named.length).toBeGreaterThan(10)
    expect(named.filter((p) => !existsSync(join(ROOT, p)))).toEqual([])
  })
})
