# Stress test plan: NMRC 3.1.0-beta.17 in the App Router

Goal: use every NMRC feature that an App Router site would realistically use, with content an author would realistically write, and find where NMRC breaks or surprises a developer (UX of the rendered page, DX of options, errors and docs). For each break, record the observed behavior and a proposed fix.

Scope rules:

- **Reasonable use only.** Real authoring patterns and common mistakes: partials with props, partials used inline or with children, conditional partials, headings with expressions, named exports, frontmatter, typos in import paths, unregistered packages, client and async server components. No synthetic limits (256 compilations, 100 levels of nesting, `__proto__` keys, megabyte documents), no Edge runtime (it would break the whole build), no server actions authored in MDX.
- The existing routes and tests stay unchanged. New routes live under `/stress`; new content under `content/stress/`; new tests in `tests/stress.spec.mjs`.
- NMRC is not modified and no dependency is added. Plugins: `remark-gfm`, `rehype-slug`, `rehype-flexible-slug`, `rehype-flexible-toc` (already installed).
- Tests assert the **observed** behavior. A card that shows a break is marked with its finding ID, so a fixed NMRC flips the test. Findings, impact and proposals are in `STRESS-FINDINGS.md`.

## 1. Audit summary (beta.17, App Router surface)

Option names are those of beta.17. In beta.25, `disableNativeImportFallback` became `disableNativeImports` and `debug.compiledSource` became `printCompiledSource`.

| Area | API | Notes relevant to the stress test |
| --- | --- | --- |
| Rendering | `evaluate`, `MDXRemote` (`onError`) | `evaluate` returns `error` for compile and run failures. Render-time errors (missing component, throwing component) are not reported and reach `error.tsx`. `prepare()` runs outside `try`: invalid YAML frontmatter rejects `evaluate` and bypasses `onError`. |
| MRF | `modules`, `disableNativeImportFallback` | Supplying `modules` (even `{}`) enables MRF. Keys are exact text after `from` (`date-fns` does not cover `date-fns/locale`). Native fallback stays on unless disabled; natively imported bindings are not checked. Values must be namespace objects. |
| SCF | `sources` (`compile-once`) | One compilation per source: the same partial used twice shares heading IDs. Children inherit root scope, not their own VFile data. `.md` keys are compiled as Markdown unless `format: "mdx"` is set (as MDX before beta.27). Missing source keys fall back to a native import with a wrapped error. |
| SICF | `sourcesCompilation: "compile-per-occurrence"` | Only flow-level `<Partial />` without children, bound by a default import, gets an instance. Inline, with children, inside `{…}` or conditional uses share the first compilation and have no instance. Instance names restart per `evaluate()`. |
| CAST | `operateInComposedAst`, `operateOnlyInComposedAst` | Analysis only; changes do not reach the page when `sources` is given. Composed plugins run without `this`. Ineligible uses are not composed (missing from a composed TOC, without a warning). |
| Plugin helpers | `getSourceId`, `getSourceInstance(Id)`, `getSourceContext`, `getSourceDeclarations` | Return `undefined` when there is nothing to report. |
| Options | `parseFrontmatter`, `scope`, `vfileDataIntoScope`, `disableImports`, `disableExports`, `disableRuntimeCache` | `vfileDataIntoScope` writes into the caller's `scope` object. Scope names that the MDX also declares (`export const title`) are a construction SyntaxError. |

Docs inconsistencies found by the audit (not runtime tests, listed in the findings): `MDXRemoteProps<TScope>` / `MDXRemoteOptions<TScope>` are documented as generic but are not; `onError` examples pass a string; README says `disableNativeImportFallback` without a registry falls back to standard MDX while the code returns an error; `debug.compiledSource` is undocumented.

## 2. Routes, content and test plan

Each route renders realistic content and a set of probe cards (the `/checks` card component: what is tested, setup, expected text, actual output).

### `/stress/guide` — documentation article (SICF + CAST)

Content `content/stress/guide/`: `article.mdx` (frontmatter, scope, GFM table, code block) and partials:

| Partial | Used as | Realistic pattern |
| --- | --- | --- |
| `Install.mdx` | `<Install pkg="…" />` twice with different props | prop-driven partial with a heading |
| `Callout.mdx` | `<Callout>…</Callout>` | partial used as a wrapper with children |
| `Warning.mdx` | inline in a sentence: `Before you start, <Warning />` | one-line partial used inline |
| `Faq.mdx` | `{showFaq && <Faq />}` | conditional partial with headings |
| `Changelog.mdx` | `<Changelog />` and `import { latest } from` | named export used by the root heading `## What's new in {latest}` |

Probes (rendered page + tests): every TOC link has exactly one target; which partial headings reach the composed TOC; instance-prefixed IDs for the two `Install` uses; `Callout` and `Faq` headings are unprefixed and missing from the TOC; the expression heading's TOC text; browser console errors caused by `<Warning />` inside a paragraph.

### `/stress/blog` — blog post (SCF, compile-once)

Content `content/stress/blog/`: `post.mdx` and partials `AuthorBio.mdx` (own frontmatter, used at the top and bottom), `Related.mdx` (`export const related = […]`, rendered with `.map`), `Newsletter.md` (plain Markdown with `a < b` and `{braces}`).

Probes: the two `AuthorBio` uses share heading IDs (SCF by design); the child reads its own frontmatter; the root reads `related` through a named import; `.md` partial without `format` (Markdown since beta.27) and with `format: "mdx"`; a `components` entry with the same name as an imported partial; a per-document plugin value (`readingTime`) seen by a child through `vfileDataIntoScope`.

### `/stress/modules` — module resolution (MRF)

Probes: a `"use client"` component through `modules` (interactive with JavaScript); an async Server Component through `modules`; a component registered directly instead of a namespace; `date-fns/locale` when only `date-fns` is registered, with and without the fallback; a missing named binding from a registry; a misspelled binding from a native module; a native local module that renders React elements (separate React copy).

### `/stress/errors` — developer mistakes

Probes: a syntax error in a partial with frontmatter (document name and file line); a misspelled partial path under SCF; `export const title` with `scope.title`; invalid YAML in a partial; invalid YAML in the root through `evaluate` (rejects instead of returning `error`); `MDXRemote` with `onError` for a compile error (control); `disableNativeImportFallback` without a registry.

Sub-routes with their own `error.tsx`: `/stress/errors/missing-component` (render-time error: `evaluate` reports nothing, `onError` is not used) and `/stress/errors/frontmatter` (invalid YAML with `MDXRemote` and `onError`).

### `/stress/listing` — several documents on one page

Content: two post previews that both use the same partial with a heading, rendered with SICF on one page; one module-level options object reused for both, with `vfileDataIntoScope`.

Probes: duplicate DOM IDs across the two documents (instance names restart per `evaluate()`); the module-level `scope` object is mutated by `vfileDataIntoScope`.

## 3. Validation

- Turbopack `npm run validate` and Webpack `npm run test:webpack`, recorded separately; both Playwright projects (JavaScript disabled and enabled).
- Standalone suites are unchanged (they run only `native-fallback.spec.mjs`).
- Tests that expect browser errors (invalid HTML nesting) assert those errors explicitly instead of the fixture's "no browser errors" rule.
