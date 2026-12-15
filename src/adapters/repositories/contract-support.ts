// Shared by the contract tests. The real-adapter suites are defined only when SDA_INTEGRATION=1, and then
// they need the emulator: a missing setting or an unreachable endpoint fails the run, it never skips.
import { randomUUID } from 'node:crypto'
import type { Notice } from '../../domain/notice'

export const integration = process.env.SDA_INTEGRATION === '1'

export function integrationSetting(name: 'SDA_TABLE_NAME' | 'SDA_NOTICE_QUEUE_URL'): string {
  const value = process.env[name]
  if (!value) throw new Error(`SDA_INTEGRATION=1 needs ${name} (demo.sh sets it from the Terraform outputs)`)
  return value
}

export const uniqueId = (prefix: string): string => `${prefix}-${randomUUID()}`

/** A moment far from today, different on every run: the shared emulator table never has to be empty. */
export const testEpoch = (): number => Date.UTC(2100, 0, 1) + Math.floor(Math.random() * 365) * 86_400_000

export const HOUR = 3_600_000

export const aNotice = (overrides: Partial<Notice> & Pick<Notice, 'id' | 'startsAt' | 'endsAt' | 'publishedAt'>): Notice => ({
  routeIds: ['HSL:1004'],
  headline: 'Track works at Lasipalatsi',
  description: 'Trams run every 10 minutes.',
  severity: 'WARNING',
  publishedBy: 'operator',
  ...overrides,
})

/** Polls until `check` returns a value or the time is up. */
export async function eventually<T>(check: () => Promise<T | null>, timeoutMs = 30_000): Promise<T> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const value = await check()
    if (value !== null) return value
    if (Date.now() > deadline) throw new Error(`Condition not met within ${timeoutMs} ms`)
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
}
