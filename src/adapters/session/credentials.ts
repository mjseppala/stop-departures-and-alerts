import { randomBytes, scrypt as scryptCb, scryptSync, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import type { Role } from '../../domain/actor'
import type { CredentialVerifier } from '../../application/ports'

const scrypt = promisify(scryptCb) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>
const KEY_LEN = 32

interface StoredUser {
  readonly role: Role
  readonly salt: Buffer
  readonly hash: Buffer
}

/** Parses `name:role:password,...` once. Only names, roles and scrypt hashes are kept; the plaintext is dropped. */
export function createDemoCredentials(spec: string): CredentialVerifier & { names: string[] } {
  const users = new Map<string, StoredUser>()
  for (const entry of spec.split(',')) {
    const [name, role, password, ...rest] = entry.trim().split(':')
    if (!name || !password || rest.length > 0 || (role !== 'rider' && role !== 'operator')) {
      throw new Error('SDA_DEMO_USERS: each entry must be name:role:password with role rider or operator')
    }
    const salt = randomBytes(16)
    users.set(name, { role, salt, hash: scryptSync(password, salt, KEY_LEN) })
  }
  // Compared against when the name is unknown, so both paths cost one scrypt (TM-S-02).
  const dummy: StoredUser = { role: 'rider', salt: randomBytes(16), hash: randomBytes(KEY_LEN) }

  return {
    names: [...users.keys()],
    async verify(username, password) {
      const user = users.get(username)
      const candidate = await scrypt(password, (user ?? dummy).salt, KEY_LEN)
      const match = timingSafeEqual(candidate, (user ?? dummy).hash)
      return user && match ? { userId: username, role: user.role } : null
    },
  }
}
