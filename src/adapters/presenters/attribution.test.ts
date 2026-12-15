import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DATA_CREDIT } from './attribution'

describe('data credit', () => {
  it('is word for word the credit in fixture/hsl-trams/NOTICE.md', () => {
    expect(readFileSync('fixture/hsl-trams/NOTICE.md', 'utf8')).toContain(DATA_CREDIT)
  })
})
