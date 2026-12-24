# SDK release checklist (npm)

**Not published.** Publishing needs the owner's explicit approval. Nothing in this repo runs `npm publish`.

## Done (see `evidence/results/package-validation.json`; regenerate with `node scripts/validate-package.mjs`)
- [x] Tarball inspected: 24 files, only `dist/`, README, LICENSE, CHANGELOG, package.json (36 kB). No tests, sources, maps or env files.
- [x] One runtime dependency, `zod` 4.6.7. No install scripts.
- [x] `npm audit` is clean for an installed copy. The earlier zod 3 dependency carried GHSA-mrhx-c7xc-m3w5 (high, memory exhaustion on large constrained collections) with no 3.x fix, so the SDK moved to zod 4.
- [x] A clean Node ESM project installs the tarball and runs a quickstart that includes a restart (a used one-time grant does not come back).
- [x] Strict TypeScript (`strict`, `skipLibCheck: false`) compiles against `NodeNext` and `Bundler` resolution, including both subpaths.
- [x] Vite builds a bundle that uses the root and `web-storage` entry points.
- [x] `publint` and `@arethetypeswrong/cli --profile esm-only` pass.
- [x] The name `consentchain-sdk` returned 404 on the registry when checked (free then; not reserved).
- [x] Unit tests (82), ConsentBench 160/160, mutation check and schema generation pass.

## Known limits to state in the release notes
- ESM only. `require()` fails with `ERR_PACKAGE_PATH_NOT_EXPORTED`. Subpath exports need `node16`, `nodenext` or `bundler` resolution (`node10` cannot resolve them).
- Not independently security reviewed. Encryption in `web-storage` does not defend against malicious script in the same page.
- Version 0.x: the API may change in a minor release.

## Before you publish (owner actions)
1. Choose the npm account or scope and enable 2FA for publishing.
2. Review `CHANGELOG.md` and the README claims once more.
3. `npm run build:sdk && npm pack -w consentchain-sdk`, then install that tarball one last time.
4. `npm publish -w consentchain-sdk --access public` (add `--provenance` from CI if you want it). Tag the commit `sdk-v0.1.0`.
5. Re-run `node scripts/validate-package.mjs` against the published version.
