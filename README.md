# Next.js 16 App Router — Module Resolution and Import

Independent integration consumer for `next-mdx-remote-client@3.1.0-beta.21`, intended to be placed alongside the existing consumers in [next-mdx-remote-client-consumers](https://github.com/talatkuyuk/next-mdx-remote-client-consumers).

Uses Next.js and `@next/mdx` 16.5.3, React 19.3.1, TypeScript 6.0.3 and Playwright 1.66.1. React and TypeScript are pinned; the other direct dependencies use caret ranges, and the committed `package-lock.json` fixes the installed versions. No NMRC source checkout, links or overrides are required. Trusted local MDX only; Node.js runtime, localhost.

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

Webpack (macOS/Linux): `npm run validate:webpack` or `npm run dev:webpack`. The Webpack scripts select the separate loader configuration using `NMRC_BUNDLER=webpack`. The scoped `react-server` resolver rule for precompiled RSC MDX follows the existing NMRC Webpack tutorial. For the `-raw-glob` routes, Webpack loads `content/runtime/partials/*.mdx` as `asset/source` and swaps `lib/raw-partials.ts` (Turbopack `import.meta.glob`) for `lib/raw-partials.webpack.ts` (`import.meta.webpackContext`). Both `/scf-raw-glob` and `/sicf-raw-glob` use it.

Playwright runs against a production build, with and without JavaScript, on port 3216 (override via `NMRC_TEST_PORT`). It does not suppress console/page errors. Each standard bundler run has 270 browser tests (135 per browser mode; the parallel-request test runs only in one mode, so 269 run and 1 is skipped), organized as:

| File | Covers |
| --- | --- |
| `tests/fixtures.mjs` | Shared `test` that fails on page/console errors, `visit()`, JS-mode helper |
| `tests/tutorial.spec.mjs` | The tutorial article on the six method routes |
| `tests/toc.spec.mjs` | TOC numbering, entries, hrefs and how many article elements each href targets |
| `tests/headings.spec.mjs` | 👉 on the `:target` heading without layout shift, duplicated-ID targeting, `#id` hover tooltips |
| `tests/checks.spec.mjs` | Every `/checks` card, grouped by feature, plus style/count/hydration details |
| `tests/native-fallback.spec.mjs` | Every `/native-fallback` probe; expectations depend on the deployment and the build (see below) |
| `tests/footnotes.spec.mjs` | The merged footnote section, reading-order numbers, instance-prefixed IDs, unique targets, own-document definitions, a clicked reference/backlink round trip, the TOC and the browser report on `/footnotes-raw-glob` |
| `tests/stress.spec.mjs` | The `/stress` routes: every probe card, plus page-level checks of IDs, TOC targets, hydration, Client Components and render-time failures (`STRESS-FINDINGS.md`) |

 `npm run test:built` tests the current production build without rebuilding. `npm run validate` runs strict package and app typechecks, build, then browser tests. Apart from the `/footnotes-raw-glob` report, which is computed in the browser, the app contains no client-side feature requiring interactivity; the enabled-JS project checks the same rendered result and browser errors, not a separate hydration-state contract.

## Features and options (beta.17)

Beta.17 removes the `enable*` flags of `evaluate()`. Supplying a registry, even `{}`, enables its feature, and `sourcesCompilation` chooses between SCF and SICF. `serialize()` keeps `enableModuleResolution`, because its `modules` are supplied later to `MDXClient`.

| Feature | Options | Contents |
| ------- | ------- | -------- |
| MRF | `modules` | Preloaded namespaces (precompiled, evaluated, packages) |
| SCF | `sources` (`sourcesCompilation: "compile-once"`, the default) | Raw MDX strings that NMRC compiles once per source; `getSourceId` names the source of a node |
| SICF | `sources` + `sourcesCompilation: "compile-per-occurrence"` | Raw MDX strings that NMRC compiles once per static occurrence, each with a source instance (`getSourceInstance`, `getSourceInstanceId`) |
| CAST | `sources` + `operateInComposedAst` / `operateOnlyInComposedAst` | Wrapped plugins run on the composed tree; without `sources` they run on the document itself |

`disableNativeImportFallback: true` (formerly `nativeModuleImportFallback: false`) turns an import missing from `modules` and `sources` into an error; it requires one of them. `sourcesCompilation` requires `sources` and must be one of the two values.

## Routes

| Route                   | Features          | Registry values                                              | Table of contents                                                               |
| ----------------------- | ----------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `/mrf-with-loader`      | MRF               | Two `@next/mdx` namespaces                                   | `remark-flexible-toc` as an ordinary plugin: root headings only                 |
| `/mrf-evaluated-module` | MRF               | `date-fns` plus three `result.mod` namespaces                | `remark-flexible-toc` as an ordinary plugin: root headings only                 |
| `/scf-raw`              | SCF + CAST + MRF  | Three raw strings in `sources`; `date-fns` in `modules`      | `operateOnlyInComposedAst(remark-flexible-toc)`: every document                 |
| `/scf-raw-glob`         | SCF + CAST + MRF  | Bundler-discovered raw strings; `date-fns` in `modules`      | `operateOnlyInComposedAst(rehype-flexible-toc)`: every document, existing IDs   |
| `/sicf-raw`             | SICF + CAST + MRF | Three raw strings in `sources`; `date-fns` in `modules`      | `operateOnlyInComposedAst(remark-flexible-toc)`: every occurrence               |
| `/sicf-raw-glob`        | SICF + CAST + MRF | Bundler-discovered raw strings; `date-fns` in `modules`      | `operateOnlyInComposedAst(rehype-flexible-toc)`: every occurrence, existing IDs |
| `/checks`               | per card          | See below                                                    | —                                                                               |
| `/native-fallback`      | MRF, SCF, SICF    | `@registry/greeting`; everything else is a native `import()` | —                                                                               |
| `/footnotes-raw-glob`   | SICF + CAST       | Bundler-discovered raw strings from `content/runtime/footnotes/partials`; instance-prefixed footnotes merged into the root section | `operateOnlyInComposedAst(rehype-flexible-toc)`: article headings, then one "Footnotes" |

Route names start with the composition feature they exercise: `mrf-` for the module resolution feature (a namespace from the `@next/mdx` loader, or the `result.mod` of a manually evaluated module), `scf-` for the source composition feature and `sicf-` for the source instance composition feature. Each `sicf-` route uses the same plugins as its `scf-` counterpart, so the only difference is the composition feature: `/sicf-raw` uses `remark-flexible-toc` + `rehype-flexible-slug`, `/sicf-raw-glob` uses `rehype-flexible-slug` + `rehype-flexible-toc`. Both `-raw-glob` routes share the bundler discovery in `lib/raw-partials.ts`; `/footnotes-raw-glob` discovers its own content with `lib/footnote-partials.ts` (Webpack: `lib/footnote-partials.webpack.ts`).

The first method uses `content/precompiled/`, the others use `content/runtime/`. The runtime methods share byte-identical source files. All methods use the tutorial's same logical URL keys, independent of filesystem paths. Options are inline at each call site. There is no component wrapper, prop forwarding in the raw/evaluated approaches, or registry reconstruction of an evaluated namespace.

Both `Introduction.mdx` partials also import `format` from the `date-fns` package and render a fixed date (`Published on January 15th, 2026.`), so every method resolves a package import inside a nested child, not only MDX imports. The precompiled partial is bundled by `@next/mdx`; the runtime methods register only `{ format }` under the exact `"date-fns"` specifier with `disableNativeImportFallback: true`, so a missing registration fails instead of silently using Node's native import.

All six routes call `evaluate()` so the page can read the TOC from `result.scope` (`vfileDataIntoScope: "toc"`), and use `rehype-flexible-slug` (also in `next.config.mjs` for `@next/mdx`). Its `prefix` comes from `lib/document-prefix.ts`. On the SCF routes, `getPrefix` uses `getSourceId` and adds the raw source name (`note-…`, `disclaimer-…`). On the SICF routes, `getZonePrefix` uses `getSourceInstanceId` and adds the source instance (`note-…`, `note-1-…`). Without a composition feature IDs are unprefixed. The shared `<Toc />` component (`components/toc.tsx`, titled *Table of Contents*) numbers each entry from the plugin's `numbering`, dropping the skipped h1 position (`1.`, `2.`, `2.1.`). `tests/toc.spec.mjs` also counts how many article elements carry each linked ID:

- `/mrf-with-loader` and `/mrf-evaluated-module` (first and second way, SCF/CAST off): partial headings render but never reach the root TOC.
- `/scf-raw` (third way): the composed remark TOC re-slugs headings, so the second `Heading For Note` becomes `#note-heading-for-note-1`, which has **no target**, while the DOM has `note-heading-for-note` twice (`Note.mdx` is one module rendered twice).
- `/scf-raw-glob`: the composed rehype TOC reads IDs that `rehype-flexible-slug` already assigned, so both entries point to the existing (duplicated) `#note-heading-for-note`.
- `/sicf-raw` and `/sicf-raw-glob` (fourth way): each `<Note />` occurrence is compiled separately, so the two headings get `note-heading-for-note` and `note-1-heading-for-note`. Both TOCs link every entry to exactly one heading. The remark TOC still re-slugs, but its single slugger sees different prefixed texts and so produces the same IDs. See `FINDINGS-HEADING-IDS.md` for why SCF cannot do this.

`Introduction.mdx` starts with `## Introduction` and `Note.mdx` with `### Heading For Note` (both variants), so the composed TOCs read `1. Introduction`, `1.1. Heading For Note`, `2. Article content`, `3. Disclaimer`, `3.1. Heading For Note`.

Every MDX heading (`components/mdx.tsx`) wraps its text in `<Tooltip />` (`components/tooltip.tsx`), which shows `#id` on hover; the label is drawn by CSS from `data-tooltip`, so it is not part of the heading text. Following a TOC link puts 👉 before the `:target` heading, absolutely positioned so the heading does not move. A duplicated ID only targets its first element. The article `h1` renders `{frontmatter.title}`, which has no text when slug plugins run, so it gets an empty `id` and no tooltip.

The first way deliberately uses `**Please note:** {props.text}` in `Note.mdx`: its callers pass `text` as a prop, because precompiled MDX has no runtime scope injection. Raw and evaluated Note retain `**Please note:** {notice}`. The first introduction passes its local `note` export to `Note`; its text currently equals the scope `notice`, so the browser test does not distinguish the two sources.

The `/checks` route shows one card per check: what it tests, its setup, the expected text and the actual outcome. With JavaScript, a badge compares actual and expected in the browser; Playwright asserts the same expectations in both modes. Cards are grouped by feature (`app/checks/_sections/`):

| Group | Cards |
| --- | --- |
| Baseline (no registry) | provider binding, component override |
| MRF | named exports, import alias vs scope, dynamic `import()` from the registry, missing registration in registry-only mode, `disableNativeImportFallback` without a registry |
| SCF | inherited scope/frontmatter/VFile metadata, bare key (`"shared-note"`), native fallback with SCF alone, dynamic `import()` reusing a prepared source, dynamically-only reached source, circular dependency, same key in both registries, `sourcesCompilation` without `sources`, mixed precompiled/raw/evaluated registry |
| SICF | unknown `sourcesCompilation` value, composition without MRF, instances in ordinary plugins without CAST, dynamic-only raw import, `import()` of a private instance key, module-only import (no instance), inline and `.map()` JSX (no instance), nested `instance.parent` |
| CAST | `operateOnlyInComposedAst` across documents, `operateInComposedAst` in both phases vs only composed, composed HAST IDs, `operateOnlyInComposedAst` without `sources` (runs on the document) |
| Merged footnotes | identical definitions as one entry in the generated section (a source used twice, the same text under different names, `*x*` vs `_x_` with a line break; case counts), reading-order numbers, TOC entry, unique targets, click round trip; references without a definition in their own file and escaped `[^name]` stay text; no footnotes anywhere (no section); MDX expression, JSX and footnote reference in a source definition (errors) |
| CSR | `serialize({ enableModuleResolution })` + `MDXClient` with a client-side `modules` registry, SSR and hydration |

Duplicate `plugin-probe` IDs in the mixed card are intentional: ordinary plugins operate on separate document ASTs.

`src/public-types.tsx` is a strict declaration probe for the package's public entry points, including the `Sources` and `SourcesCompilation` types, the registry options, CAST helpers, `getSourceId` and the beta.17 `getSourceInstance` / `getSourceInstanceId` / `SourceInstance`.

## Merged footnotes

`/footnotes-raw-glob` uses SICF + CAST and the plugins of `/sicf-raw-glob`, plus GFM footnotes from `remark-gfm`, `lib/rehype-zone-footnotes.ts` and `lib/rehype-merged-footnotes.ts`. `content/runtime/footnotes/article.mdx` imports Introduction, Disclaimer and Note; Introduction and Disclaimer import Note too. Every document defines its own footnotes: the Article, Introduction (as `[^intro]`) and Disclaimer define the same text, and Note references its own twice.

Why it is needed: with default GFM footnotes, every compiled document renders its own `<section data-footnotes>` with the same IDs (`user-content-fn-info`, `user-content-fnref-info`, `footnote-label`) and numbers its footnotes from 1. Every reference then leads to the first definition on the page, every `aria-describedby` points to a label that exists several times, and the composed TOC lists one "Footnotes" label per document. `remarkRehypeOptions.clobberPrefix` cannot help: it accepts only one string for every document, and `footnote-label` is hardcoded in `mdast-util-to-hast` (upstream request: [syntax-tree/mdast-util-to-hast#78](https://github.com/syntax-tree/mdast-util-to-hast/issues/78)). These rehype plugins fix this without NMRC changes:

- `rehypeZoneFootnotes` (ordinary plugin, once per document) prefixes footnote IDs and their links with the instance of the occurrence (`getSourceInstanceId`), for example `note-1-user-content-fn-info`. The root document has no instance and keeps the default IDs.
- `rehypeCollectFootnotes` (ordinary plugin) removes the footnote sections of every document and keeps their definitions. Identical definitions become one entry, which keeps the ID of the first one compiled (the root's, if it has one); every reference links to its entry, and every `aria-describedby` points to `footnote-label`. A placeholder at the end of the root renders the merged section: a copy of the first generated section (so the label keeps the `footnoteLabel*` options) with `id="footnote-label"` and all entries, or nothing when no document has a footnote.
- `rehypeNumberFootnotes` (inside `operateOnlyInComposedAst`) numbers the entries in reading order, which only the composed tree has, and records every reference to each one. It also replaces the placeholder in the composed tree with the section it renders, so a TOC plugin placed after it lists "Footnotes". The backlinks are regenerated with the same markup as `mdast-util-to-hast`, one per reference from any document. `withFootnotes(components)` adds the components that render the numbers and the section (with `hast-util-to-jsx-runtime`, a direct dependency for that reason). `createMergedFootnotes()` runs once per request, inside the page.

Rule: every document is plain GFM with its own definitions; no remark plugin of ours is involved. Definitions that look the same to the reader are one entry, whatever their names and documents. The comparison uses the generated HTML tree:

- It counts case, quotes, dashes, markup, link targets and the spacing inside code blocks.
- It ignores IDs, backlinks, the Markdown notation (`*a*` or `_a_`), line breaks and extra spaces, and the Unicode form of a letter (NFC).

Case counts because the two mistakes are not equal: a wrong merge silently drops text the author wrote, while a missed merge only repeats a line.

Result: one "Footnotes" section after the article with two entries, numbered in reading order: the Article's note (1), identical in three documents, with three backlinks to the Introduction, Article and Disclaimer references, and Note's (2), identical in its three occurrences, with six backlinks. All IDs are unique, every footnote link and `aria-describedby` has exactly one target, and every reference leads to an entry with its own definition's text. The TOC lists the six article headings, then "Footnotes" once.

Limits and notes:

- Definitions are rendered outside their own document, so they must be static Markdown. MDX expressions, JSX or footnote references inside a definition throw an error that names the footnote.
- A reference without a definition in its own file stays text, as in GFM, even if another document defines that name.
- Authors copy a shared definition into each file that uses it. If one copy changes, both versions are listed and every link still works.

The browser report under the article lists every reference, its targets, what it resolves to and whether a backlink returns to it.

## Stress routes

`/stress` adds routes with realistic content (`content/stress/`) and common mistakes, to find where NMRC breaks or surprises in the App Router: a documentation article (SICF + CAST), a partial used inside a sentence, a blog post (SCF), module resolution with Client and async Server Components, a native component module with a hook (and its fixes with `recma-mdx-import-react` and `recma-mdx-share-react`), the load order of native modules with `recma-mdx-share-react`, a third-party component library (`react-icons`), a native module that throws while it loads (it stops `next dev` because of a Node.js bug, see S16 in `STRESS-FINDINGS.md`), footnotes with JSX and expressions, developer mistakes and their error reporting, and two documents on one page. The existing routes are unchanged. The plan is in `STRESS-TEST-PLAN.md`; the findings, their impact and proposed fixes are in `STRESS-FINDINGS.md`. The tests assert the observed behavior, so a fixed NMRC makes the corresponding test fail and the finding can be closed. The routes that fail by design (hydration error, render-time errors answering 500) are tested with Playwright's plain `test` and assert those errors explicitly instead of the shared no-browser-errors rule.

## Native module import fallback

`/native-fallback` runs one `evaluate()` per probe, so a failing import never hides another result. It covers eight modes: MRF; SCF and SICF, each without MRF, with MRF, and with MRF and `disableNativeImportFallback: true`; and MRF with the fallback disabled. Each mode imports four targets, statically and with `import()`, from the root document and from a nested raw source:

- the Node.js built-in `node:path`
- the npm package `date-fns`
- the local module `native-modules/greeting.mjs`
- the preloaded registry entry `@registry/greeting`

Two extra sections cover a local module with its own npm dependency (`native-modules/published.mjs` imports `date-fns`) and two ways of deriving `baseUrl` (`process.cwd()` vs `import.meta.url`). The page also shows the bundler, build output and tracing configuration (inlined by `next.config.mjs`), and the tests derive their expectations from them.

Standalone output (`output: "standalone"`) is opt-in through `NMRC_OUTPUT=standalone`. `scripts/standalone-server.mjs` copies `.next/standalone` plus `.next/static` to an isolated directory and starts `server.js` there. The directory must be outside the project, with no `node_modules` in any parent. The server runs under `node --permission` with reads and writes limited to that directory, so neither the project's `node_modules` nor the original source tree can make a native import succeed by accident. Set the directory with `NMRC_STANDALONE_DIR` (default: a new directory in the OS temp directory). The copy is removed when the server stops: Playwright stops it with SIGTERM (`gracefulShutdown`), and the script deletes the directory before exiting. Set `NMRC_STANDALONE_KEEP=1` to keep it for inspection. Only `tests/native-fallback.spec.mjs` (24 tests) and `tests/stress-standalone.spec.mjs` (8 tests: the stress routes with native imports and `recma-mdx-share-react`) run against standalone; the standard runs ignore the latter.

| Script | Build | Served by |
| --- | --- | --- |
| `npm run validate` / `validate:webpack` | default output | `next start` in the project |
| `npm run test:standalone` / `test:standalone:webpack` | standalone, no extra tracing | isolated `server.js` |
| `npm run test:standalone:traced` / `test:standalone:traced:webpack` | standalone, `NMRC_TRACE_NATIVE=1` | isolated `server.js` |

`NMRC_TRACE_NATIVE=1` is the only deployment configuration change, tested separately. It adds `outputFileTracingIncludes` for `/native-fallback` (`./native-modules/**/*` and `./node_modules/date-fns/**/*`), because file tracing cannot see imports that MDX performs at request time. Without it, standalone output has no `date-fns`, and the npm probes and `published.mjs` fail with `Cannot find package 'date-fns'`. Webpack bakes the build-time path into `import.meta.url`, so in an isolated standalone copy a `baseUrl` derived from it points into the original tree and is denied. Turbopack relocates it. See `AUDIT-NATIVE-FALLBACK.md` for the full matrix and root causes.

## Add to the existing consumer repository

The folder is independently runnable without any root changes. Run the commands above inside it.

The existing root `scripts/browser.mjs` and `scripts/sync-fixtures.mjs` assume the original generic consumer fixture suite. Do not register this app as a normal `kind: "app"` project without adapting those dispatch paths. For optional integration with the root `setup`, `versions`, `update-nmrc`, `typecheck:all`, `build:all`, `test:all` and `validate` commands, see `MATRIX-INTEGRATION.md`.

## Verification status

Against the published `next-mdx-remote-client@3.1.0-beta.21` and `unified-mdx-expression-values@1.3.0` with Node 24.22.3: strict package and app typechecks, production builds and all 269 Playwright tests that run (1 skipped by design) pass with both Turbopack and Webpack. The 24 `/native-fallback` tests and the 8 `stress-standalone` tests also pass against isolated standalone output with both bundlers, with and without `NMRC_TRACE_NATIVE=1`. Record Turbopack and Webpack results separately on each upgrade. Do not suppress errors or change dependency pins to obtain a green result.
