import { request, type FullConfig } from '@playwright/test'
import { passwordOf, type DemoUser } from './support'

const USERS: DemoUser[] = ['rider-a', 'rider-b', 'operator']

/** One token per demo user for the whole run, handed to the tests through the environment (never a file). */
export default async function globalSetup(config: FullConfig): Promise<void> {
  const baseURL = config.projects[0]?.use.baseURL
  const api = await request.newContext({ baseURL })
  const tokens: Record<string, string> = {}
  for (const user of USERS) {
    const res = await api.post('/api/v1/tokens', { data: { username: user, password: passwordOf(user) } })
    if (!res.ok()) throw new Error(`token for ${user}: HTTP ${res.status()}`)
    tokens[user] = ((await res.json()) as { token: string }).token
  }
  await api.dispose()
  process.env.SDA_E2E_TOKENS = JSON.stringify(tokens)
}
