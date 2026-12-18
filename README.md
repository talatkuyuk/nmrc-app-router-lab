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

Webpack (macOS/Linux): `npm run validate:webpack` or `npm run dev:webpack`. The Webpack scripts select the separate loader configuration using `NMRC_BUNDLER=webpack`. The scoped `react-server` resolver rule for precompiled RSC MDX follows the existing NMRC Webpack tutorial. For `/scf-raw-glob`, Webpack loads `content/runtime/partials/*.mdx` as `asset/source` and swaps `app/scf-raw-glob/partials.ts` (Turbopack `import.meta.glob`) for `app/scf-raw-glob/partials.webpack.ts` (`import.meta.webpackContext`).

Playwright runs against a production build, with and without JavaScript, on port 3216 (override via `NMRC_TEST_PORT`). It does not suppress console/page errors. Each bundler run has 96 browser tests (48 per browser mode), organized as:

| File | Covers |
| --- | --- |
| `tests/fixtures.mjs` | Shared `test` that fails on page/console errors, `visit()`, JS-mode helper |
| `tests/tutorial.spec.mjs` | The tutorial article on the four method routes |
| `tests/toc.spec.mjs` | TOC numbering, entries, hrefs and how many article elements each href targets |
| `tests/headings.spec.mjs` | 👉 on the `:target` heading without layout shift, duplicated-ID targeting, `#id` hover tooltips |
| `tests/checks.spec.mjs` | Every `/checks` card, grouped by feature, plus style/count/hydration details |
 `npm run test:built` tests the current production build without rebuilding. `npm run validate` runs strict package and app typechecks, build, then browser tests. The app contains no client-side feature requiring interactivity; the enabled-JS project checks the same rendered result and browser errors, not a separate hydration-state contract.

## Feature flags (beta.5)

Since beta.5 every RSC composition feature is opt-in, and a registry supplied without its flag is a configuration error (even `{}`):

| Option                           | Registry  | Contents                                   |
| -------------------------------- | --------- | ------------------------------------------ |
| `enableModuleResolution` (MRF)   | `modules` | Preloaded namespaces (precompiled, evaluated, packages) |
| `enableSourceComposition` (SCF)  | `sources` | Raw MDX strings that NMRC compiles itself  |
| `enableComposedAst` (CAST)       | —         | Requires SCF; runs `operateInComposedAst` / `operateOnlyInComposedAst` plugins on the composed tree |

## Routes

| Route                   | Flags            | Registry values                                         | Table of contents                                                             |
| ----------------------- | ---------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `/mrf-with-loader`      | MRF              | Two `@next/mdx` namespaces                              | `remark-flexible-toc` as an ordinary plugin: root headings only               |
| `/mrf-evaluated-module` | MRF              | `date-fns` plus three `result.mod` namespaces           | `remark-flexible-toc` as an ordinary plugin: root headings only               |
| `/scf-raw`              | SCF + CAST + MRF | Three raw strings in `sources`; `date-fns` in `modules` | `operateOnlyInComposedAst(remark-flexible-toc)`: every document               |
| `/scf-raw-glob`         | SCF + CAST + MRF | Bundler-discovered raw strings; `date-fns` in `modules` | `operateOnlyInComposedAst(rehype-flexible-toc)`: every document, existing IDs |
| `/checks`               | per card         | See below                                               | —                                                                             |

Route names start with the composition feature they exercise: `mrf-` for the module resolution feature (a namespace from the `@next/mdx` loader, or the `result.mod` of a manually evaluated module) and `scf-` for the source composition feature. NMRC beta.6 is planned to add SICF (source instance composition feature) as an alternative to SCF; this consumer will then gain `/sicf-raw` (`remark-flexible-toc` + `rehype-flexible-slug`, like `/scf-raw`) and `/sicf-raw-glob` (`rehype-flexible-slug` + `rehype-flexible-toc`, like `/scf-raw-glob`).

The first method uses `content/precompiled/`, the others use `content/runtime/`. The runtime methods share byte-identical source files. All methods use the tutorial's same logical URL keys, independent of filesystem paths. Options are inline at each call site. There is no component wrapper, prop forwarding in the raw/evaluated approaches, or registry reconstruction of an evaluated namespace.

Both `Introduction.mdx` partials also import `format` from the `date-fns` package and render a fixed date (`Published on January 15th, 2026.`), so every method resolves a package import inside a nested child, not only MDX imports. The precompiled partial is bundled by `@next/mdx`; the runtime methods register only `{ format }` under the exact `"date-fns"` specifier with `nativeModuleImportFallback: false`, so a missing registration fails instead of silently using Node's native import.

All four routes call `evaluate()` so the page can read the TOC from `result.scope` (`vfileDataIntoScope: "toc"`), and use `rehype-flexible-slug` (also in `next.config.mjs` for `@next/mdx`). With effective CAST, its `prefix` (`lib/document-prefix.ts`, via `getNodeDocumentId`) adds the raw source name (`note-…`, `disclaimer-…`); without CAST no node has a document identity, so IDs are unprefixed. The shared `<Toc />` component (`components/toc.tsx`, titled *Table of Contents*) numbers each entry from the plugin's `numbering`, dropping the skipped h1 position (`1.`, `2.`, `2.1.`). `tests/toc.spec.mjs` also counts how many article elements carry each linked ID:

- `/mrf-with-loader` and `/mrf-evaluated-module` (first and second way, SCF/CAST off): partial headings render but never reach the root TOC.
- `/scf-raw` (third way): the composed remark TOC re-slugs headings, so the second `Heading For Note` becomes `#note-heading-for-note-1`, which has **no target**, while the DOM has `note-heading-for-note` twice (`Note.mdx` is one module rendered twice).
- `/scf-raw-glob`: the composed rehype TOC reads IDs that `rehype-flexible-slug` already assigned, so both entries point to the existing (duplicated) `#note-heading-for-note`.

`Introduction.mdx` starts with `## Introduction` and `Note.mdx` with `### Heading For Note` (both variants), so the composed TOCs read `1. Introduction`, `1.1. Heading For Note`, `2. Article content`, `3. Disclaimer`, `3.1. Heading For Note`.

Every MDX heading (`components/mdx.tsx`) wraps its text in `<Tooltip />` (`components/tooltip.tsx`), which shows `#id` on hover; the label is drawn by CSS from `data-tooltip`, so it is not part of the heading text. Following a TOC link puts 👉 before the `:target` heading, absolutely positioned so the heading does not move. A duplicated ID only targets its first element. The article `h1` renders `{frontmatter.title}`, which has no text when slug plugins run, so it gets an empty `id` and no tooltip.

The first way deliberately uses `**Please note:** {props.text}` in `Note.mdx`: its callers pass `text` as a prop, because precompiled MDX has no runtime scope injection. Raw and evaluated Note retain `**Please note:** {notice}`. The first introduction passes its local `note` export to `Note`; its text currently equals the scope `notice`, so the browser test does not distinguish the two sources.

The `/checks` route shows one card per check: what it tests, its setup, the expected text and the actual outcome. With JavaScript, a badge compares actual and expected in the browser; Playwright asserts the same expectations in both modes. Cards are grouped by feature (`app/checks/_sections/`):

| Group | Cards |
| --- | --- |
| Baseline (flags off) | provider binding, component override |
| MRF | named exports, import alias vs scope, dynamic `import()` from the registry, missing registration in registry-only mode, `modules` without flag |
| SCF | inherited scope/frontmatter/VFile metadata, bare key (`"shared-note"`), native fallback with SCF alone, dynamic `import()` reusing a prepared source, dynamically-only reached source, circular dependency, same key in both registries, `sources` without flag, mixed precompiled/raw/evaluated registry |
| CAST | `operateOnlyInComposedAst` across documents, `operateInComposedAst` in both phases vs only composed, composed HAST IDs, `enableComposedAst` without SCF |
| CSR | `serialize({ enableModuleResolution })` + `MDXClient` with a client-side `modules` registry, SSR and hydration |

Duplicate `plugin-probe` IDs in the mixed card are intentional: ordinary plugins operate on separate document ASTs.

`src/public-types.tsx` is a strict declaration probe for the package's public entry points, including the beta.5 `Sources` type, feature flags and CAST helpers.

## Add to the existing consumer repository

The folder is independently runnable without any root changes. Run the commands above inside it.

The existing root `scripts/browser.mjs` and `scripts/sync-fixtures.mjs` assume the original generic consumer fixture suite. Do not register this app as a normal `kind: "app"` project without adapting those dispatch paths. For optional integration with the root `setup`, `versions`, `update-nmrc`, `typecheck:all`, `build:all`, `test:all` and `validate` commands, see `MATRIX-INTEGRATION.md`.

## Verification status

Validated against the published `next-mdx-remote-client@3.1.0-beta.5` with Node 24.22.3: strict package and app typechecks, production builds and all 84 Playwright tests pass with both Turbopack and Webpack. Record Turbopack and Webpack results separately on each upgrade. Do not suppress errors or change dependency pins to obtain a green result.
