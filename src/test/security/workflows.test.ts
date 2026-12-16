import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { files } from './threat-model'

/** The parts of TM-T-01 that can be read from the workflow files themselves; the jobs they define run on GitHub only. */

const workflows = files('.github/workflows', /\.ya?ml$/).map((f) => ({ f, text: readFileSync(f, 'utf8') }))

describe('workflows', () => {
  it('TM-T-01: every action is pinned to a full commit hash', () => {
    expect(workflows.length).toBeGreaterThan(0)
    const uses = workflows.flatMap(({ f, text }) => [...text.matchAll(/^\s*(?:-\s+)?uses:\s*(\S+)/gm)].map((m) => `${f}: ${m[1]}`))
    expect(uses.length).toBeGreaterThan(5)
    expect(uses.filter((u) => !/@[0-9a-f]{40}$/.test(u) && !/: \.\//.test(u))).toEqual([])
  })

  it('TM-T-01: no workflow uses pull_request_target, and every workflow and job sets permissions', () => {
    for (const { f, text } of workflows) {
      expect(text, f).not.toMatch(/pull_request_target/)
      expect(text, `${f}: top-level permissions`).toMatch(/^permissions:/m)
      const jobs = text.slice(text.search(/^jobs:/m)).split(/^ {2}(?=[\w-]+:\s*$)/m).slice(1)
      expect(jobs.length, f).toBeGreaterThan(0)
      for (const job of jobs) expect(job, `${f}: job ${job.split(':')[0]}`).toMatch(/^ {4}permissions:/m)
    }
  })
})
