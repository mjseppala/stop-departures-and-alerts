import type { CodegenConfig } from '@graphql-codegen/cli'

/**
 * Typed documents for the timetable gateway. The schema is the SDL file in this repository, never a running
 * server, so generation needs no network. The output is committed; `npm run codegen:check` fails when it drifts.
 */
const config: CodegenConfig = {
  schema: 'upstream-timetable/schema.graphql',
  documents: ['src/adapters/gateways/timetable-graphql/**/*.ts', '!src/adapters/gateways/timetable-graphql/gql/**'],
  ignoreNoDocuments: false,
  generates: {
    'src/adapters/gateways/timetable-graphql/gql/': {
      preset: 'client',
      config: { documentMode: 'string', useTypeImports: true, enumsAsTypes: true, scalars: { Long: 'number' } },
      presetConfig: { fragmentMasking: { unmaskFunctionName: 'getFragmentData' } },
    },
  },
}

export default config
