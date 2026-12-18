# Audit: NMRC native module import fallback in Next.js production

## Environment

| Item | Version |
| --- | --- |
| next-mdx-remote-client | 3.1.0-beta.6 (published) |
| next, @next/mdx | 16.5.3 |
| react, react-dom | 19.3.1 |
| date-fns | 4.4.0 |
| TypeScript | 6.0.3 |
| @playwright/test | 1.66.1 (Chromium headless shell 1260) |
| Node.js | 24.22.3 (x64) |
| npm | 12.2.3 |
| OS | macOS 26.7.3 (Darwin 25.6.0, x86_64) |

Bundlers: Turbopack (`next build`) and Webpack (`next build --webpack`, `NMRC_BUNDLER=webpack`). NMRC was not modified.

## What was tested

`/native-fallback` runs one `evaluate()` per probe. Each probe imports exactly one module and renders one expression, so a failing import cannot hide another result.

**Modes:**

| Mode | Options |
| --- | --- |
| `mrf` | `enableModuleResolution`, `modules` (fallback default: enabled) |
| `mrf-off` | as above + `nativeModuleImportFallback: false` |
| `scf` | `enableSourceComposition` only |
| `scf-mrf` | SCF + MRF, fallback enabled |
| `scf-mrf-off` | SCF + MRF, fallback disabled |
| `sicf` | `enableSourceInstanceComposition` only |
| `sicf-mrf` | SICF + MRF, fallback enabled |
| `sicf-mrf-off` | SICF + MRF, fallback disabled |

**Targets** (each imported statically and with `import()`, from the root document and, in SCF/SICF modes, from a nested raw source):

| Target | Specifier | Loaded by |
| --- | --- | --- |
| Node.js built-in | `node:path` | native `import()` |
| npm package | `date-fns` | native `import()` |
| Local module | `./greeting.mjs` → `<cwd>/native-modules/greeting.mjs` | native `import()` |
| Preloaded registry | `@registry/greeting` | `modules` (MRF modes only) |

That is 104 matrix probes. Two extra sections:

- **Local module with its own npm dependency:** `native-modules/published.mjs` imports `date-fns` (static and dynamic, MRF mode).
- **baseUrl strategies:** the local module loaded with a `baseUrl` from `join(process.cwd(), "native-modules/")` and from `new URL("../../native-modules/", import.meta.url)`.

The page also reports `process.cwd()`, the page module's `import.meta.url`, and the build facts that `next.config.mjs` inlines: bundler, output mode and tracing configuration. The tests derive their expectations from these facts.

### Standalone isolation

`scripts/standalone-server.mjs` copies `.next/standalone` and `.next/static` to a directory outside the project. It refuses any target inside or containing the project, or with a `node_modules` directory in any parent. It then starts `server.js` with:

```sh
node --permission --allow-fs-read=<dir> --allow-fs-write=<dir> server.js
```

The permission model is what makes the isolation real. Without it, absolute paths baked into the build still reach the original source tree on the build machine. Verified:

- From the isolated directory, `import("file://<project>/native-modules/greeting.mjs")` fails with `ERR_ACCESS_DENIED`.
- The same Webpack standalone copy started without `--permission` loads the local module from the original tree through `import.meta.url`, which is a misleading success (see F3).

The Next.js standalone server needs no other permissions (no workers, no child processes) to serve this application.

## Test matrix and results

| Build mode | Turbopack | Webpack |
| --- | --- | --- |
| Standard production (`next build` + `next start`) | ✅ 136/136 (all suites; 24 native-fallback) | ✅ 136/136 |
| Standalone, isolated, no extra configuration | ✅ 24/24 (with the expected failures below) | ✅ 24/24 (with the expected failures below) |
| Standalone, isolated, `NMRC_TRACE_NATIVE=1` (`outputFileTracingIncludes`) | ✅ 24/24 | ✅ 24/24 |

The 24 native-fallback tests run in both browser modes (JS disabled and enabled). "Passed" means every probe produced exactly the expected value or the expected error.

### Actual outcomes per target

Outcomes are the same for static and dynamic imports, for root and nested sources, and for MRF, SCF and SICF, whenever the fallback is enabled.

| Target | Standard (T/W) | Standalone (T) | Standalone (W) | Standalone + tracing includes (T/W) |
| --- | --- | --- | --- | --- |
| `node:path` | ✅ | ✅ | ✅ | ✅ |
| `date-fns` | ✅ | ❌ `Cannot find package 'date-fns'` | ❌ same | ✅ |
| `./greeting.mjs` (cwd baseUrl) | ✅ | ✅ | ✅ | ✅ |
| `@registry/greeting` | ✅ | ✅ | ✅ | ✅ |
| `./published.mjs` (imports `date-fns`) | ✅ | ❌ `Cannot find package 'date-fns'` | ❌ same | ✅ |
| `./greeting.mjs` (`import.meta.url` baseUrl) | ✅ | ✅ | ❌ `Access to this API has been restricted` | T ✅ / W ❌ |

With the fallback disabled (`mrf-off`, `scf-mrf-off`, `sicf-mrf-off`), every non-registry probe fails as intended in all deployments, for root and nested sources, static and dynamic:

```
[module resolution in mdx] Module "node:path" is not registered
```

Registry probes succeed. In standard production, 74 of the 104 matrix probes import and 30 fail by design: 6 in `mrf-off`, and 12 each in `scf-mrf-off` and `sicf-mrf-off`. In standalone output without tracing includes, a further 18 `date-fns` probes and both `published.mjs` probes fail (F1, F2).

## Required standalone deployment configuration

1. **Copy `.next/static` (and `public/`, if any)** next to `server.js`. This is documented by Next.js and needed for any standalone app, not only for NMRC.
2. **Make every native import target part of the deployment.** File tracing cannot see imports that MDX performs at request time. For this application:

   ```js
   outputFileTracingIncludes: {
     "/native-fallback": ["./native-modules/**/*", "./node_modules/date-fns/**/*"],
   },
   ```

   `date-fns` has no runtime dependencies. A package that has them needs its whole dependency closure included.
3. **Derive `baseUrl` from the deployed location** (`process.cwd()`; the standalone `server.js` calls `process.chdir(__dirname)`), not from `import.meta.url` under Webpack.

No change to NMRC, `serverExternalPackages` or manual dependency copying was needed.

## Failures and root causes

### F1. npm packages imported only natively are missing from standalone output

**Reproduce:** `npm run test:standalone` or `npm run test:standalone:webpack`; any `npm` probe with the fallback enabled.

**Error:**

```
Cannot find package 'date-fns' imported from <dir>/.next/server/chunks/ssr/node_modules_<hash>._.js   (Turbopack)
Cannot find package 'date-fns' imported from <dir>/.next/server/chunks/40.js                          (Webpack)
```

**Root cause:**

1. NMRC performs native imports with a constructed function, `return import(specifier);` (`lib/function-cache.js`, `run-with-native-module-resolution.js`, `run-with-source-instances.js`).
2. Node.js resolves a bare specifier in Function-constructed code from the module that constructed the function, not from `process.cwd()` and not from `baseUrl`. Verified in plain Node.js.
3. Both bundlers bundle NMRC into a server chunk: `next-mdx-remote-client` is absent from both standalone `node_modules` trees. The referrer is therefore that chunk, and resolution walks up to `<standalone>/node_modules`.
4. Output file tracing (`@vercel/nft` for Webpack, Turbopack's tracer) only follows statically analyzable imports. A specifier that exists only inside MDX source is invisible.
5. `date-fns` is also used by application code, but it is bundled there, so it is not copied to `node_modules` either.

**Owner:** Next.js tracing works as designed. Making native targets part of the deployment is the application's job. NMRC should document this (see recommendations).

### F2. Dependencies of native local modules are not traced

**Reproduce:** the `dependency/*` probes in either standalone run without tracing includes.

**Observation:** both bundlers copy `native-modules/published.mjs` (the directory is traced, see F5), but not the `date-fns` it imports:

```
Cannot find package 'date-fns' imported from <dir>/native-modules/published.mjs
```

**Root cause (inference consistent with the traces):** the directory is reached through a filesystem path expression, `join(process.cwd(), "native-modules/")`, so its files are included as files. Their own imports are not analyzed as module dependencies.

**Owner:** Next.js tracing behavior; the application must include the dependency closure.

### F3. Webpack bakes the build-time path into `import.meta.url`

**Reproduce:** `npm run test:standalone:webpack`, row `baseurl/import-meta-url`.

**Observation:** the page module's `import.meta.url` differs by bundler.

- Turbopack: `file://<deployed dir>/app/native-fallback/page.tsx`, computed at runtime.
- Webpack: `file://<build machine project>/app/native-fallback/page.tsx`, a constant.

A `baseUrl` derived from it under Webpack points into the original source tree. Results:

- **Isolated under `--permission`:** `Access to this API has been restricted. Use --allow-fs-read to manage permissions.`
- **Without `--permission`, on the build machine:** the import succeeds by reading the original tree. Verified, and misleading.
- **On another machine:** it would fail with a not-found error. Not tested; this is an inference.

Tracing includes cannot fix this.

**Owner:** Next.js/Webpack behavior. The application must choose a portable `baseUrl`. NMRC documentation should warn about it.

### F4. Without MRF, `nativeModuleImportFallback: false` is silently ignored

**Reproduce:**

```js
evaluate({ source: 'import { posix } from "node:path";\n\n{posix.join("a", "b")}', options: { enableSourceComposition: true, nativeModuleImportFallback: false } });
```

The same happens with `enableSourceInstanceComposition`. The module is imported natively, and there is no error or warning.

**Root cause:** `nativeFallback = !disableImports && (enableModuleResolution !== true || nativeModuleImportFallback !== false)` (`evaluate-with-source-composition` / `evaluate-with-source-instance-composition`). The option is documented as "only applicable when `enableModuleResolution` is true".

The only ways to forbid native imports are:

- MRF with `nativeModuleImportFallback: false`; a `modules: {}` registry is enough. Covered by `scf-mrf-off` and `sicf-mrf-off`.
- `disableImports`.

**Owner:** NMRC: API ergonomics and documentation. Behavior matches the documented contract.

### F5. Local native modules are traced only because the path expression is analyzable (observation)

`native-modules/` appears in `.next/server/app/native-fallback/page.js.nft.json` for both bundlers. Both trace `join(process.cwd(), "native-modules/")` as a filesystem reference, which is why `greeting.mjs` works in standalone without configuration.

A `baseUrl` built from configuration, environment variables or data would not be traced. This is an inference; it was not tested.

**Owner:** application. Relying on this implicit tracing is fragile; an explicit `outputFileTracingIncludes` entry is safer.

## Ownership summary

| Limitation | NMRC | Next.js | Application |
| --- | --- | --- | --- |
| F1: native-only npm packages untraced | Document | By design (static tracing) | Include, or register in `modules` |
| F2: dependencies of native local modules untraced | Document | Tracing behavior | Include the closure |
| F3: Webpack `import.meta.url` is the build path | Document | Bundler behavior | Use a deployment-relative `baseUrl` |
| F4: flag ignored without MRF | Warn or document prominently | — | Enable MRF to restrict |
| F5: implicit tracing of local modules | — | Tracing behavior | Prefer explicit includes |

No NMRC defect was found. Native fallback behaves the same for MRF, SCF and SICF, for root and nested sources, and for static and dynamic imports. Every failure was caused by deployment contents or by `baseUrl` choice.

## Recommended documentation changes (NMRC)

1. **Resolution point.** Native fallback runs at request time in the deployed server. Bare specifiers resolve from where NMRC's code is loaded (in Next.js, the bundled server chunk). They do not resolve from `process.cwd()`, from `baseUrl`, or from the application's `package.json`. Relative specifiers are first resolved against `baseUrl`.
2. **Standalone and traced deployments.** Packages and local modules that only MDX imports are not traced. Show an `outputFileTracingIncludes` example, and say that a package's runtime dependency closure must be included too.
3. **Prefer registries in production.** Register npm packages in `modules` (they are then bundled and traced normally). Use `nativeModuleImportFallback: false` for deterministic deployments, and keep native fallback for Node.js built-ins or controlled cases.
4. **Restricting SCF/SICF.** State next to `nativeModuleImportFallback` that without MRF the option is ignored, and that SCF/SICF users can enable MRF with an empty `modules` registry to forbid native imports. Alternatively, NMRC could warn when the option is passed without MRF.
5. **`baseUrl` for local modules.** Use a deployment-relative absolute file URL (for example from `process.cwd()`). Under Webpack, `import.meta.url` in server code is the build machine's source path and is not portable.
6. **Production validation notes.** The "production integration … must be revalidated" notes in `docs/source-composition.md` can reference this matrix: standard and standalone, Turbopack and Webpack, MRF/SCF/SICF.

## Not covered

- Other machines or containers (Docker), serverless platforms (Vercel functions), Windows.
- Edge runtime, where native fallback does not apply.
- CommonJS npm packages and packages with transitive dependencies.
- `serverExternalPackages` as an alternative to tracing includes.
- Performance (out of scope).

The first standalone Turbopack build stalled for about 12 minutes before the build process started. Every later standalone build finished in under a minute. This was not reproduced and is not attributed to NMRC.
