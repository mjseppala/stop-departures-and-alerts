import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { describe, expect, it } from 'vitest'
import { files, section, threatModel } from './threat-model'

/**
 * The entry-point inventory (threat model, section 6) is derived from the source tree: a new route handler, page,
 * Server Action or tRPC procedure fails this test until it is classified there. (OWASP Next.js Security Cheat Sheet:
 * "so new entry points fail tests until classified".)
 */

const inventory = section(threatModel(), 6)

/** app/api/v1/stops/[id]/route.ts → /api/v1/stops/{id}; app/api/trpc/[trpc]/route.ts → /api/trpc/* */
const urlOf = (file: string, leaf: RegExp) =>
  ('/' + file.replace(/^app\//, '').replace(leaf, ''))
    .replace(/\/$/, '')
    .replace(/\[trpc\]/, '*')
    .replace(/\[(\w+)\]/g, '{$1}') || '/'

describe('entry-point inventory', () => {
  it('TM-E-01: every route handler (app/**/route.ts) is in the threat model, section 6', () => {
    const routes = files('app', /route\.ts$/).map((f) => urlOf(f, /\/?route\.ts$/))
    expect(routes.length).toBeGreaterThan(10)
    expect(routes.filter((r) => !inventory.includes(`\`${r}\``))).toEqual([])
  })

  it('TM-E-01: every page (app/**/page.tsx) is in the threat model, section 6', () => {
    const pages = files('app', /page\.tsx$/).map((f) => urlOf(f, /\/?page\.tsx$/).replace(/\{id\}/g, '[id]'))
    expect(pages.length).toBeGreaterThan(5)
    expect(pages.filter((p) => !inventory.includes(`\`${p}\``))).toEqual([])
  })

  it("TM-E-01: every exported function of every 'use server' file is in the threat model, section 6", () => {
    const serverFiles = [...files('app', /\.tsx?$/), ...files('src', /\.tsx?$/)].filter((f) => /^\s*['"]use server['"]/m.test(readFileSync(f, 'utf8')))
    expect(serverFiles.length).toBeGreaterThan(0)
    const actions = serverFiles.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/^export async function (\w+)/gm)].map((m) => m[1] as string))
    expect(actions.length).toBeGreaterThan(3)
    expect(actions.filter((a) => !inventory.includes(`\`${a}\``))).toEqual([])
  })

  it('TM-E-01: every tRPC procedure is in the threat model, section 6, with its base procedure', () => {
    const procedures = files('src/adapters/trpc/routers', /\/(?!_)\w+\.ts$/).flatMap((f) =>
      [...readFileSync(f, 'utf8').matchAll(/^\s+(\w+): (public|protected)Procedure/gm)].map((m) => ({ name: `${basename(f, '.ts')}.${m[1]}`, base: m[2] as string })),
    )
    expect(procedures.length).toBeGreaterThan(4)
    expect(procedures.filter((p) => !inventory.includes(`\`${p.name}\``))).toEqual([])
    // Signed-in procedures are listed as such: the table line that names a protected procedure says "signed in".
    const protectedLine = inventory.split('\n').find((l) => l.includes('/api/trpc/*')) ?? ''
    for (const p of procedures.filter((x) => x.base === 'protected')) expect(protectedLine).toMatch(new RegExp(`\`${p.name}\`[^;]*signed in|signed in[^;]*\`${p.name}\``, 'i'))
  })
})
