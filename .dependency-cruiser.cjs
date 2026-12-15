/** The Dependency Rule (Robert C. Martin, "The Clean Architecture", 2012): source code dependencies point inwards only. */
module.exports = {
  forbidden: [
    {
      name: 'domain-imports-nothing-else',
      severity: 'error',
      comment: 'Entities: no other ring, no npm package, no Node built-in.',
      from: { path: '(^|/)src/domain/', pathNot: '\\.test\\.ts$' },
      to: { pathNot: '(^|/)src/domain/' },
    },
    {
      name: 'use-cases-point-inwards-only',
      severity: 'error',
      comment: 'Use cases: only domain and application. No next, react, zod, trpc, graphql, aws-sdk.',
      from: { path: '(^|/)src/application/', pathNot: '\\.test\\.ts$' },
      to: { pathNot: '(^|/)src/(application|domain)/' },
    },
    {
      name: 'adapters-do-not-know-the-shell',
      severity: 'error',
      comment: 'Interface adapters never import the framework shell (app/, src/ui, src/main).',
      from: { path: '(^|/)src/adapters/' },
      to: { path: '(^|/)(app|src/ui|src/main)/' },
    },
    {
      name: 'shell-gets-view-models-not-entities',
      severity: 'error',
      comment: 'Pages and components talk to adapters (presenters, contracts) and the composition root, not to inner rings.',
      from: { path: '^(app|src/ui)/' },
      to: { path: '(^|/)src/(domain|application)/', dependencyTypesNot: ['type-only'] },
    },
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
  ],
  options: {
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)\\.next/' },
  },
}
