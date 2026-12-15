// Code generation drift check for CI: generates the typed GraphQL documents in memory (nothing is written)
// and compares them byte for byte with the committed files in the output folder. Needs no git and no network.
// Exit 1 with the names of the files that differ, are missing or are extra.
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { generate } from '@graphql-codegen/cli'
import config from '../codegen.ts' // Node 24 strips the types of codegen.ts

const root = resolve(import.meta.dirname, '..')
const outDir = Object.keys(config.generates)[0]
const outputs = await generate({ ...config, cwd: root, silent: true }, false)

const expected = new Map(outputs.map((o) => [relative(root, resolve(root, o.filename)), o.content]))
const committed = readdirSync(join(root, outDir), { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile())
  .map((d) => relative(root, join(d.parentPath, d.name)))

const differ = []
for (const [file, content] of expected) {
  let onDisk
  try {
    onDisk = readFileSync(join(root, file), 'utf8')
  } catch {
    onDisk = undefined
  }
  if (onDisk !== content) differ.push(`${file} (${onDisk === undefined ? 'missing' : 'differs'})`)
}
for (const file of committed) if (!expected.has(file)) differ.push(`${file} (not generated)`)

if (differ.length > 0) {
  console.error(`Generated GraphQL code is out of date. Run \`npm run codegen\` and commit:\n  ${differ.join('\n  ')}`)
  process.exit(1)
}
console.log(`Generated GraphQL code is up to date (${expected.size} files in ${outDir}).`)
