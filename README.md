# Next.js 16 App Router — Module Resolution and Import

Independent integration consumer for `next-mdx-remote-client@3.1.0-beta.5`, intended to be placed alongside the existing consumers in [next-mdx-remote-client-consumers](https://github.com/talatkuyuk/next-mdx-remote-client-consumers).

Uses Next.js and `@next/mdx` 16.5.1, React 19.3.1 and TypeScript 6.0.3. All direct dependencies are exact versions and `package-lock.json` is committed. No NMRC source checkout, links or overrides are required. Trusted local MDX only; Node.js runtime, localhost.

## Run

Use Node 24 LTS (or the existing consumer matrix's supported Node versions).

```sh
npm ci
npm run browser:install
npm run validate
```

Do not replace the exact beta version with `latest` or use force/legacy peer dependency installation.

Development: `npm run dev`, visit `http://127.0.0.1:3000`.

Production Turbopack: `npm run build && npm start`.

Webpack (macOS/Linux): `npm run validate:webpack` or `npm run dev:webpack`. The Webpack scripts select the separate loader configuration using `NMRC_BUNDLER=webpack`. The scoped `react-server` resolver rule for precompiled RSC MDX follows the existing NMRC Webpack tutorial. For `/raw-glob`, Webpack loads `content/runtime/partials/*.mdx` as `asset/source` and swaps `app/raw-glob/partials.ts` (Turbopack `import.meta.glob`) for `app/raw-glob/partials.webpack.ts` (`import.meta.webpackContext`).

Playwright runs against a production build, with and without JavaScript, on port 3216 (override via `NMRC_TEST_PORT`). It does not suppress console/page errors. Each bundler run has ten browser tests (four article routes plus `/checks`, x two browser modes). `npm run test:built` tests the current production build without rebuilding. `npm run validate` runs strict package and app typechecks, build, then browser tests. The app contains no client-side feature requiring interactivity; the enabled-JS project checks the same rendered result and browser errors, not a separate hydration-state contract.

## Feature flags (beta.5)

Since beta.5 every RSC composition feature is opt-in, and a registry supplied without its flag is a configuration error (even `{}`):

| Option                           | Registry  | Contents                                   |
| -------------------------------- | --------- | ------------------------------------------ |
| `enableModuleResolution` (MRF)   | `modules` | Preloaded namespaces (precompiled, evaluated, packages) |
| `enableSourceComposition` (SCF)  | `sources` | Raw MDX strings that NMRC compiles itself  |
| `enableComposedAst` (CAST)       | —         | Requires SCF; runs `operateInComposedAst` / `operateOnlyInComposedAst` plugins on the composed tree |

## Routes

| Route          | Flags     | Registry values                        | Preparation                                                                 |
| -------------- | --------- | -------------------------------------- | --------------------------------------------------------------------------- |
| `/precompiled` | MRF       | Two imported MDX namespaces            | `@next/mdx` compiles the partials; its bundler resolves `Note.mdx` and `date-fns`. |
| `/raw`         | SCF + MRF | Three raw MDX strings in `sources`; `date-fns` in `modules` | NMRC prepares the reachable dependency graph and inherits scope/components. |
| `/raw-glob`    | SCF + MRF | Bundler-discovered raw strings; `date-fns` in `modules` | Same as `/raw`, but `sources` is built by `import.meta.glob` / `webpackContext`. |
| `/evaluated`   | MRF       | `date-fns` plus three complete `result.mod` namespaces | Explicit evaluation in dependency order, `Note.mdx` first.                  |
| `/checks`      | mixed     | Mixed values and standalone evaluation | Additional assertions described below.                                      |

The first method uses `content/precompiled/`, the others use `content/runtime/`. The runtime methods share byte-identical source files. All methods use the tutorial's same logical URL keys, independent of filesystem paths. Options are inline at each call site. There is no component wrapper, prop forwarding in the raw/evaluated approaches, or registry reconstruction of an evaluated namespace.

Both `Introduction.mdx` partials also import `format` from the `date-fns` package and render a fixed date (`Published on January 15th, 2026.`), so every method resolves a package import inside a nested child, not only MDX imports. The precompiled partial is bundled by `@next/mdx`; the runtime methods register only `{ format }` under the exact `"date-fns"` specifier with `nativeModuleImportFallback: false`, so a missing registration fails instead of silently using Node's native import.

The first way deliberately uses `**Please note:** {props.text}` in `Note.mdx`: its callers pass `text` as a prop, because precompiled MDX has no runtime scope injection. Raw and evaluated Note retain `**Please note:** {notice}`. The first introduction passes its local `note` export to `Note`; its text currently equals the scope `notice`, so the browser test does not distinguish the two sources.

The additional `/checks` route verifies standard RSC provider binding (all flags off), explicit partial component overrides, named exports from direct namespace registration, root AST-derived metadata inherited by nested raw sources via `vfileDataIntoScope`, child frontmatter, unselected VFile data isolation, standard import aliasing, the flag guard error for `modules` without `enableModuleResolution`, a composed-AST (CAST) heading collector using `operateOnlyInComposedAst` and `getNodeDocumentId`, and a mixed precompiled/evaluated (`modules`) plus raw (`sources`) registry with GFM tables and heading IDs. Duplicate `plugin-probe` IDs are intentional in this diagnostic route: ordinary plugins operate on separate document ASTs. The alias case uses a local registered namespace rather than an external package. The main tutorial routes are kept independent of these additional checks.

`src/public-types.tsx` is a strict declaration probe for the package's public entry points, including the beta.5 `Sources` type, feature flags and CAST helpers.

## Add to the existing consumer repository

The folder is independently runnable without any root changes. Run the commands above inside it.

The existing root `scripts/browser.mjs` and `scripts/sync-fixtures.mjs` assume the original generic consumer fixture suite. Do not register this app as a normal `kind: "app"` project without adapting those dispatch paths. For optional integration with the root `setup`, `versions`, `update-nmrc`, `typecheck:all`, `build:all`, `test:all` and `validate` commands, see `MATRIX-INTEGRATION.md`.

## Verification status

Validated against the published `next-mdx-remote-client@3.1.0-beta.5` with Node 24.22.3: strict package and app typechecks, production builds and all ten Playwright tests pass with both Turbopack and Webpack. Record Turbopack and Webpack results separately on each upgrade. Do not suppress errors or change dependency pins to obtain a green result.
