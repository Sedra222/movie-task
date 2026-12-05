# Decisions log

Record deviations from `docs/PLAN.md` and other non-obvious choices here.

## T01 – Project foundation

| Decision | Rationale |
|---|---|
| **Vitest instead of Jest** for unit and e2e tests | The NestJS 12 CLI scaffold ships with Vitest (ESM-first). Keeping Vitest avoids fighting the scaffold and matches Nest's current defaults. Wherever the plan mentions Jest / `jest-e2e.json`, use Vitest / `vitest.config.ts` + `vitest.config.e2e.ts` instead. Mocks use `vi.fn()`, not `jest.fn()`. |
| **`unplugin-swc` + `.swcrc` for tests** | Vite/esbuild does not emit TypeScript decorator metadata. NestJS dependency injection relies on `emitDecoratorMetadata`, so Vitest is configured with `unplugin-swc` and `.swcrc` enables `legacyDecorator` + `decoratorMetadata`. |
| **`strictPropertyInitialization: false`** | `strict: true` is on. Nest/TypeORM-style classes often declare properties that are set by the framework rather than the constructor; turning this flag off avoids false positives without weakening the other strict checks. |
| **ESLint (flat config) instead of the scaffold's oxlint** | PLAN §2 lists ESLint + Prettier. Replaced the scaffold's oxlint lint script with `eslint` + `typescript-eslint` + `eslint-plugin-prettier`, and wired them through Husky + lint-staged on pre-commit. |
| **No `@nestjs/observe`** | Telemetry is out of scope for this assignment. The scaffold's `ObserveModule` and placeholder app key/secret were removed and the package uninstalled. |
| **Empty DDD folders with `.gitkeep`** | PLAN §4 folder layout is created up front so later tasks drop files into known places; `.gitkeep` keeps empty directories in git. |
| **`.npmrc` keeps `legacy-peer-deps=true`** | Required on this machine for installs to succeed; do not remove it. |
