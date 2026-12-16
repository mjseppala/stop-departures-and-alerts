import type { NextConfig } from 'next'

// The static policy of the docs' "Without Nonces" section (guides/content-security-policy), on every route. A nonce
// policy was tried on the per-request pages and blocked their scripts: with Cache Components each of them is served
// from a prerendered static shell whose scripts carry no nonce (the guide: PPR "is incompatible" with nonces).
const STATIC_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ')

const securityHeaders = [
  { key: 'Content-Security-Policy', value: STATIC_CSP },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
]

// Frozen into server.js at build time (standalone output): nothing here may differ per environment.
const nextConfig: NextConfig = {
  output: 'standalone',
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  experimental: { agentFeedback: false },
  // The build-time timetable (upstream-timetable/src/upstream.ts) reads files from a computed path, which makes the
  // tracer copy the whole project into the image. None of those files is needed at run time.
  outputFileTracingExcludes: {
    '**': [
      './{app,src,docs,test,scripts,infra,functions,fixture,upstream-timetable,docker,openapi,e2e,.github}/**',
      './*.{md,ts,mjs,cjs,sh,json}',
      './LICENSE',
    ],
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
    ]
  },
}

export default nextConfig
