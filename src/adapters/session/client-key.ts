/** The key the sign-in limiter counts per client when no proxy of ours is in front (local, CI). */
export const DIRECT_CLIENT = 'direct'

/**
 * The client address for rate limiting, trusting only the proxies we run (TM-S-02). Each trusted proxy appends
 * one entry to X-Forwarded-For, so the client is the entry `hops` places from the right; anything to its left was
 * sent by the client and is ignored. With 0 hops the header is ignored entirely. In the AWS shape
 * (CloudFront, then the load balancer) SDA_TRUSTED_PROXY_HOPS is 2: the address CloudFront appended.
 */
export function clientKeyFrom(forwardedFor: string | null, hops: number): string {
  if (hops <= 0 || !forwardedFor) return DIRECT_CLIENT
  const entries = forwardedFor.split(',').map((e) => e.trim())
  const entry = entries[entries.length - hops]
  if (entries.length < hops || !entry) return DIRECT_CLIENT
  return entry.slice(0, 64)
}
