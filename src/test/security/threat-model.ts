import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

/** Reading docs/security/threat-model.md and the repository's files for the two glue tests. */

export const ROOT = process.cwd()
export const THREAT_MODEL = join(ROOT, 'docs/security/threat-model.md')

/** The text of one numbered section ("## 6. …") up to the next "## ". */
export function section(markdown: string, n: number): string {
  const start = markdown.search(new RegExp(`^## ${n}\\. `, 'm'))
  if (start < 0) throw new Error(`section ${n} not found in the threat model`)
  const rest = markdown.slice(start + 3)
  const end = rest.search(/^## /m)
  return end < 0 ? rest : rest.slice(0, end)
}

export const threatModel = () => readFileSync(THREAT_MODEL, 'utf8')

const SKIP = new Set(['node_modules', '.git', '.next', '.state', 'test-results', 'playwright-report', 'arch-fixture', '.terraform'])

/** Every file under `dir` (relative to the repository) whose path matches `pattern`. */
export function files(dir: string, pattern: RegExp): string[] {
  const out: string[] = []
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (SKIP.has(e.name)) continue
      const p = join(d, e.name)
      if (e.isDirectory()) walk(p)
      else if (pattern.test(relative(ROOT, p))) out.push(relative(ROOT, p))
    }
  }
  walk(join(ROOT, dir))
  return out.sort()
}

export interface Threat {
  id: string
  response: string
  proof: string
}

/** The rows of the register (section 8): id, response and mitigation, proof. */
export function register(markdown: string): Threat[] {
  return section(markdown, 8)
    .split('\n')
    .filter((l) => /^\| TM-[A-Z]-\d{2} /.test(l))
    .map((l) => {
      const cells = l.split('|').map((c) => c.trim())
      return { id: cells[1] ?? '', response: cells[6] ?? '', proof: cells[7] ?? '' }
    })
}
