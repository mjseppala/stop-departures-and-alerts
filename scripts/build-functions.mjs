// Bundles each notice function into <outDir>/<name>/index.mjs for Terraform's archive_file.
// The AWS SDK stays external: the Lambda runtime supplies it, and a bundled SDK v3 fails to start on
// AWS Emulator's runtime (aws/aws-emulator#715).
import { build } from 'esbuild'
import { resolve } from 'node:path'

const outDir = process.argv[2]
if (!outDir) {
  console.error('usage: node scripts/build-functions.mjs <outDir>')
  process.exit(2)
}

const entries = { notices: 'functions/notices/handler.ts', expire: 'functions/notices/expire.ts' }

for (const [name, entry] of Object.entries(entries)) {
  await build({
    entryPoints: [entry],
    outfile: resolve(outDir, name, 'index.mjs'),
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node24',
    external: ['@aws-sdk/*'],
    legalComments: 'none',
    logLevel: 'warning',
  })
  console.log(`built ${name} -> ${resolve(outDir, name, 'index.mjs')}`)
}
