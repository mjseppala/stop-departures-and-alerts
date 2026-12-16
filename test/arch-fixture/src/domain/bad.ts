// Deliberately breaks the Dependency Rule; used only by `npm run arch:selftest`.
import { headers } from 'next/headers'

export const bad = headers
