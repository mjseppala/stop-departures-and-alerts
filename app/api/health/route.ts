import { connection } from 'next/server'

/** Liveness for the container health check. Per request (never prerendered) and touches no AWS service. */
export async function GET() {
  await connection()
  return Response.json({ status: 'ok' }, { headers: { 'cache-control': 'no-store' } })
}
