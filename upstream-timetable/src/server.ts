import { createServer } from 'node:http'
import { createUpstream } from './upstream'

/** "Now" for the service: DEMO_NOW (an ISO time) freezes the clock for stable demos and tests; otherwise the real clock. */
function clockFromEnv(value: string | undefined): () => number {
  if (!value) return () => Date.now()
  const fixed = Date.parse(value)
  if (Number.isNaN(fixed)) throw new Error('DEMO_NOW must be an ISO 8601 time')
  return () => fixed
}

const port = Number(process.env.PORT ?? 4000)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a port number')
const host = process.env.HOST ?? '127.0.0.1'

const yoga = createUpstream({ now: clockFromEnv(process.env.DEMO_NOW) })
const server = createServer(yoga)
server.listen(port, host, () => console.log(`upstream-timetable listening on http://${host}:${port}${yoga.graphqlEndpoint}`))
// Node as PID 1 in a container has no default SIGTERM handler.
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => server.close(() => process.exit(0)))
