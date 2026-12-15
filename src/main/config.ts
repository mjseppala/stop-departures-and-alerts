import { z } from 'zod'

const hex32 = z.string().regex(/^[0-9a-fA-F]{64,}$/, { error: 'must be at least 32 bytes written as hex' })

const Env = z.object({
  SDA_TABLE_NAME: z.string().min(1),
  SDA_NOTICE_QUEUE_URL: z.url(),
  SDA_TIMETABLE_GRAPHQL_URL: z.url(),
  SDA_DIGITRANSIT_KEY: z.string().min(1).optional(),
  SDA_SESSION_SECRET: hex32,
  SDA_REVALIDATE_SECRET: z.string().min(32, { error: 'must be at least 32 characters' }),
  SDA_DEMO_USERS: z.string().min(1),
  DEMO_NOW: z.iso.datetime({ offset: true }).optional(),
  // Proxies in front that append to X-Forwarded-For: 0 here and in CI; 2 in the AWS shape (CloudFront, load balancer).
  SDA_TRUSTED_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
})

export type Config = z.infer<typeof Env>

/** Validates the environment. Fails closed with the names of the bad variables, never their values. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  // An empty string counts as unset, as `KEY=` in an env file means.
  const cleaned = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== ''))
  const parsed = Env.safeParse(cleaned)
  if (parsed.success) return parsed.data
  const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${cleaned[String(i.path[0])] === undefined ? 'missing' : i.message}`)
  throw new Error(`Configuration error: ${problems.join('; ')}`)
}
