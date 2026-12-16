// Proves the architecture gate bites: the fixture's domain file imports next/headers and must be refused.
import { spawnSync } from 'node:child_process'

const r = spawnSync('npx', ['depcruise', 'test/arch-fixture/src', '--config', '.dependency-cruiser.cjs', '--no-progress'], { encoding: 'utf8' })
const out = `${r.stdout}${r.stderr}`
if (r.status !== 0 && out.includes('domain-imports-nothing-else')) {
  console.log('arch:selftest ok: the forbidden import in test/arch-fixture was refused')
  process.exit(0)
}
console.error('arch:selftest FAILED: dependency-cruiser did not refuse the forbidden import\n' + out)
process.exit(1)
