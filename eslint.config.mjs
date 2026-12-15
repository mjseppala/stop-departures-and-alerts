import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // TM-I-02: React escaping is the XSS defence; raw HTML is never rendered.
      'no-restricted-syntax': [
        'error',
        { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: 'Raw HTML is not allowed (TM-I-02).' },
      ],
    },
  },
  globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts', '.state/**', 'test/arch-fixture/**', 'src/adapters/gateways/timetable-graphql/gql/**', 'src/clients/rest/schema.d.ts', 'functions/dist/**', 'playwright-report/**', 'test-results/**']),
])
