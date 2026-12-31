# Stress findings: NMRC 3.1.0-beta.17 in the App Router

Plan: `STRESS-TEST-PLAN.md`. Routes: `/stress/*`. Tests: `tests/stress.spec.mjs` (they assert the observed behavior, so fixing a finding makes its test fail).

Environment: next-mdx-remote-client 3.1.0-beta.17 (published), re-run on 3.1.0-beta.18 (only S2 changed, see there), on 3.1.0-beta.19 (S8, S9 and S12 fixed) and on 3.1.0-beta.21 with unified-mdx-expression-values 1.3.0 (a decision for every finding, see "Decision (beta.21)" in each; beta.20 was not tested), and on 3.1.0-beta.24 with @mdx-js/mdx 3.2.0 (production builds, standalone output and `next dev`; no finding changed, and S16 still stops `next dev`; beta.22 and beta.23 were not tested), and on 3.1.0-beta.25 (production builds and standalone output, not `next dev`; no finding changed; `disableNativeImportFallback` is now `disableNativeImports` and `debug` is now `debugNativeImports` and `printCompiledSource`; the old names are ignored at runtime without a warning, only TypeScript reports them), and on 3.1.0-beta.26 (production builds and standalone output, not `next dev`; no finding changed; new: the path of the article in error messages, hints in `modules` errors, see "What works well", and N7), and on 3.1.0-beta.27 (production builds and standalone output, not `next dev`; S4 fixed, N7 documented, and the namespace hint covers named imports). Before any test changed, beta.21 failed only the S7 card; S4 and N4 kept passing because the S4 default did not change and the N4 card checked the start of the message. recma-mdx-import-react 1.2.8, recma-mdx-share-react 1.0.1 (1.0.0 for S15), react-icons 5.7.0, Next.js 16.5.3, React 19.3.1, Node.js 24.22.3, production builds and `next dev` with Turbopack and Webpack, standalone output. NMRC was not modified.

Legend:

- **S** = break or surprise, with a proposal.
- **N** = expected MDX or documented behavior, worth knowing.
- **D** = documentation issue.

Severity is for a typical site:

- **high**: wrong output or a crash without a clear cause.
- **medium**: silent loss, or a confusing error.
- **low**: a cosmetic issue or a DX papercut.

## Summary

| ID | Severity | Where | One line |
| --- | --- | --- | --- |
| S12 | fixed (beta.19) | `/stress/listing` | Up to beta.18, a module-level `scope` object was mutated by `vfileDataIntoScope`; concurrent documents got the same `result.scope`. beta.19 copies the scope. |
| S13 | high | `/stress/native-hooks` | A natively imported component that calls a hook crashes: `Cannot read properties of null (reading 'useId')`; Node.js loads a second React. Fixed with `recma-mdx-import-react` (components written for it) and `recma-mdx-share-react` (ordinary components), see `/stress/native-hooks-shared` (the same MDX with the plugin) and `/stress/native-hooks-runtime`. |
| S14 | medium, documented | `/stress/native-load-order` | With `recma-mdx-share-react`, the first import of a native module decides its React for the whole process, with or without the plugin. Will not change; the docs say to use the plugin in every document that imports the module. |
| S15 | fixed (1.0.1) | `/stress/third-party` | `recma-mdx-share-react` 1.0.0 replaced missing React exports with throwing functions, so `react-icons` failed while loading (`React.createContext && …`). 1.0.1 leaves `createContext` undefined and the icon renders. |
| S16 | high (dev), Node.js bug | `/stress/native-throws` | A native module that throws while it loads stops `next dev` (Turbopack and Webpack); production returns the error. Cause: nodejs/node#67964. |
| S9 | fixed (beta.19) | `/stress/errors`, `/stress/errors/frontmatter` | Up to beta.18, invalid YAML in the root frontmatter rejected `evaluate()` and bypassed `onError`; in a partial the error did not name the partial. beta.19 returns it as `error`, with the document and the file line. |
| S8 | fixed (beta.19) | `/stress/errors` | Up to beta.18, `export const title` in a partial plus `scope.title` on the page was `Identifier 'title' has already been declared`. beta.19: the partial's own value wins; in the article the clash stays an error that names `scope`. |
| S2 | solved (plugin), documented | `/stress/guide` | `{showFaq && <Faq />}` is left out of the composed TOC and has no instance. `remarkMdxResolveExpressions` (unified-mdx-expression-values 1.3.0) resolves the condition at compile time. |
| S3 | solved (existing API), documented | `/stress/inline-partial` | `Before you upgrade, <Warning />` renders `<p>` inside `<p>`. `<Warning components={{ p: "span" }} />` gives valid HTML. |
| S4 | fixed (beta.27) | `/stress/blog` | Up to beta.26, a `.md` partial was MDX unless `mdxOptions.format` was `"detect"`. Since beta.27 it is Markdown by default; `format: "mdx"` keeps it MDX. |
| S11 | solved (existing API), documented | `/stress/listing` | Instance names restart in every `evaluate()` (`summary-summary` twice); the article's name in the slug prefix makes all IDs unique. |
| S5 | by design, documented | `/stress/blog` | A partial sees the article's plugin data (`readingTime`), not its own. |
| S6 | documented | `/stress/modules` | An unregistered subpath loads natively without a signal; `debugNativeImports: true` shows it. |
| S7 | fixed (beta.21) | `/stress/modules` | A misspelled or missing binding from a native module is an error (`has no export named "gret"`, `has no default export`). |
| S1 | documented | `/stress/guide` | Headings with an expression lose it in the slug and the TOC; `withExpressionValues` is the documented fix (not applied here). |

## Findings

### S12 — A shared `scope` object is mutated (high, fixed in beta.19)

- **Scenario.** A common pattern: `const sharedOptions = { scope: { site }, vfileDataIntoScope: "toc", … }` at module level, spread into two `evaluate()` calls run with `Promise.all`.
- **Observed.** The spread copies the options object, not its `scope`. `vfileDataIntoScope` writes into that object, and `result.scope` *is* that object. Consequences:
  - Both results report the same TOC: the last one written.
  - The module keeps `toc` between requests: `Object.keys(sharedOptions.scope)` is `site, toc`.
  - Each document's MDX receives whatever was written last.
- **Impact.** A listing page shows wrong tables of contents. Under concurrent requests, data from one request can leak into another.
- **Proposal (NMRC).** Copy the scope before injecting VFile data (`const scope = { ...options.scope }`) and return the copy as `result.scope`. Document that `scope` values are passed by reference, but the object itself is not mutated.
- **Fixed in beta.19.** `evaluate()` and `serialize()` copy the scope (property descriptors, so getters are kept) and return the copy as `result.scope`. Observed on `/stress/listing`: each post has its own TOC (`#shipping-a-static-site | #summary-summary` and `#caching-for-static-sites | #summary-summary`), the results are different objects, and `Object.keys(sharedOptions.scope)` stays `site`. The workaround (`scope: { ...sharedOptions.scope }` in every call) is no longer needed.

### S13 — Native component modules that use hooks crash (high)

- **Scenario.** MDX imports `IdBadge` from a local `badges.mjs` that is not registered in `modules`. The module imports `react` and calls `useId()`.
- **Observed.** The native `import()` resolves `react` from `node_modules`, a copy outside the bundle that Next.js renders with. The hook reads a null dispatcher: `TypeError: Cannot read properties of null (reading 'useId')`.
  - The page answers 500 and `error.tsx` shows the redacted error.
  - A component without hooks (`StaticBadge`) renders, which makes the problem look random.
- **Impact.** Any component library loaded through the fallback breaks as soon as it uses hooks or context.
- **Fix for own components: `recma-mdx-import-react`** (`/stress/native-hooks-runtime`, verified with Turbopack and Webpack).
  - The plugin adds `const React = arguments[0].React` and passes `runtimeProps: { React }` to every default-imported local component (`.js`, `.mjs`, `.cjs`, `.jsx`).
  - A component that calls `runtimeProps.React.useId()` renders, both without a registry and with `modules: {}`. NMRC's MRF compiler checks accept the plugin.
  - Limits:
    - The component must be written for it (take `React` from `props.runtimeProps`, not from its own `import "react"`).
    - It must be the module's default export: named imports (`import { Badge } from "./badges.mjs"`) are not detected.
    - Third-party libraries that import `react` themselves are not fixed.
- **Fix for ordinary components: `recma-mdx-share-react` 1.0.1** (`/stress/native-hooks-runtime`, Node.js 22.15 or later).
  - The plugin adds one statement that hands `arguments[0]` (the React and JSX runtime of the page) to a `module.registerHooks` hook. The hook answers `react`, `react/jsx-runtime` and `react/jsx-dev-runtime` for the modules that MDX imports and for the modules that those import.
  - The unchanged `IdBadge` (`import { useId } from "react"`) renders as a named import without a registry, as a default import with `modules: {}`, in a partial (SCF), and in two instances of a partial (SICF, each with its own `useId()` value).
  - `/stress/native-hooks-shared` renders the same MDX as `/stress/native-hooks`. Only `recmaPlugins: [recmaMdxShareReact]` and the copy `share/badges.mjs` (needed because of S14) differ: the page answers 200 with `Native with a hook: id badge`. Verified on beta.24 in production and `next dev` with both bundlers.
  - Limits: Server Components have no `useState`, `useEffect` or `createContext` (the plugin names a missing hook in its error; `createContext` is `undefined` since 1.0.1); Node.js cannot load `.jsx`/`.tsx`; Node.js loads a module once, so the first import decides its React (S14). In 1.0.0 the throwing replacements broke feature checks in libraries (S15).
- **Proposal (NMRC docs).** Done in NMRC: README "Passing components to MDX" and "Components and hooks" in `docs/module-resolution.md`. beta.18 adds `debug: { nativeImports: true }` (`debugNativeImports: true` since beta.25), which prints each import that is not in `modules` or `sources` before Node.js loads it; observed in the server log: `[next-mdx-remote-client] native import: "file:///…/share/badges.mjs" is not in "modules" or "sources", so Node.js loads it`.
- **Workaround.** Register the component module under the URL that NMRC resolves the import to, not the text after `from`: a relative import is resolved against `baseUrl` first.

  ```ts
  import * as badges from "./badges.mjs";
  const modules = { [new URL("./badges.mjs", baseUrl).href]: badges };
  ```

  With the key `"./badges.mjs"` the import misses the registry and silently uses the native fallback. `disableNativeImports: true` shows the key that NMRC looks for. (An earlier version of this file gave `modules: { "./badges.mjs": badges }`, which is wrong.)

### S14 — The first import of a native module decides its React (medium, recma-mdx-share-react)

- **Scenario.** `/stress/native-load-order`: two documents import the same local module, one with `recma-mdx-share-react` and one without. The module reports which React copy it got. `a.mjs` is imported first without the plugin, `b.mjs` first with it.
- **Observed.**
  - `a.mjs` keeps `node_modules` React for the later document with the plugin, so a hook in it would still crash.
  - `b.mjs` keeps the page React for the later document without the plugin.
  - A module that failed to load stays failed for the process: with 1.0.0, after the S15 error, the same import without the plugin returned the same error (prototype, not a permanent test).
  - The result depends on which route the process renders first. In this project, other routes import `content/stress/native/badges.mjs` without the plugin, so the plugin cards use a copy (`share/badges.mjs`).
- **Impact.** Enabling the plugin for some documents and not for others gives results that depend on request order and on restarts.
- **Proposal (`recma-mdx-share-react` docs).** State that the plugin must be enabled for every document of the process that imports a module, or for none, and that a module the application already loaded outside the bundler keeps its first React.

### S15 — The plugin's throwing replacements break feature checks (fixed in recma-mdx-share-react 1.0.1)

- **Scenario.** `/stress/third-party`: MDX imports `{ FaGithub }` from `react-icons/fa` (5.7.0) without a registry.
- **Observed.**
  - With the plugin, loading the module fails: `react-icons` runs `React.createContext && React.createContext(…)`, and the plugin replaces `createContext`, which the page React lacks, with a function that throws. `evaluate()` returns `[recma-mdx-share-react] React.createContext is not available here…`.
  - The same library bundled by the application works (control card): the React of Server Components has no `createContext`, so the check skips the context.
  - Without the plugin (prototype): the route answers 500 with `Functions cannot be passed directly to Client Components … {children: function}`. `react-icons` renders `<IconContext.Consumer>` with a function child, which the RSC renderer rejects.
  - With `serverExternalPackages: ["react-icons"]` (prototype): the application's own `<FaGithub />` fails with the same error, and the MDX import gets the module that the application loaded, in both orders. This is a property of `react-icons` as an external package in Server Components, not of NMRC; the configuration is not kept.
- **Impact.** A popular library that works in Server Components when bundled cannot be imported natively, with or without the plugin.
- **Proposal (`recma-mdx-share-react`).** Leave the exports that the page React lacks `undefined`, as the React of Server Components does, at least for non-hook APIs such as `createContext`, and keep the throwing replacement only for hooks (`use…`).
- **Fixed in 1.0.1.** The plugin leaves `createContext` undefined. With the plugin, `react-icons` now renders natively (`Icon: GitHub`) in production and in `next dev` with both bundlers, and `/stress/third-party` no longer stops the development server. The other missing exports (`useState`, `useEffect`, …) still throw with the plugin's message. In standalone output the package is still missing, because only MDX imports it natively.
- **Recommendation.** Register third-party libraries through `modules`; the plugin is for components that cannot be registered.

### S16 — A native module that throws while it loads stops `next dev` (high in development)

- **Scenario.** `/stress/native-throws`: MDX imports a local module whose top-level code throws (`throw new Error("broken.mjs failed while loading")`), with plain `evaluate` and no plugin. With `recma-mdx-share-react` 1.0.0 the same happened on `/stress/third-party`, where the plugin made `react-icons` throw while it loaded (S15, fixed in 1.0.1).
- **Observed** (Next.js 16.5.3, React 19.3.1, Node.js 24.22.3, NMRC 3.1.0-beta.18):
  - `next dev` with Turbopack and with Webpack prints the error and exits with code 1. The request gets no response. The stack goes through NMRC's `evaluate` and the page, so NMRC receives the rejection.
  - `next start` survives, and `evaluate` returns the error, which the card shows.
  - Plain Node.js with NMRC's `evaluate` survives, and `evaluate` returns the error.
  - Next's development handlers for `uncaughtException` and `unhandledRejection` only log, and the process still exits.
- **Impact.** One broken native module stops the development server for the whole site, while production shows the error.
- **Cause (found by the NMRC session).** A bug of Node.js, not of NMRC, the plugin or the bundler. In development React installs an `async_hooks` hook whose `promiseResolve` calls `performance.now()`. While a module that throws synchronously is evaluated, Node.js throws that module's error from the `performance.now()` call, and a throwing hook ends the process, so the error handlers never see it. Production does not install the hook. Reported as [nodejs/node#67964](https://github.com/nodejs/node/issues/67964). Per the NMRC session, Node.js 20.20.2 catches the error; 22, 24 and 26 exit; syntax errors, missing files, `.cjs` files and a top-level `await` before the error are caught.
- **Status.** Open in Node.js. The warning on `/stress/native-throws` stays and links the issue.

### Deployment and development checks for `recma-mdx-share-react`

- **Standalone output** (`tests/stress-standalone.spec.mjs`, all four standalone variants). The plugin works in the isolated copy under the Node.js permission model: all cards of `/stress/native-hooks-runtime` and `/stress/native-load-order` match the standard build, and `/stress/native-throws` returns the error.
  - Both bundlers trace `join(process.cwd(), "content/stress/native/")` without `outputFileTracingIncludes`, so the `.mjs` files and the partial are present with and without `NMRC_TRACE_NATIVE`. An include for them changed nothing and was not kept.
  - `react-icons`, which only MDX imports natively, is missing from the untraced output: `Cannot find package 'react-icons' imported from …`. The page's own bundled import does not bring the package into the output. With `NMRC_TRACE_NATIVE=1`, `outputFileTracingIncludes` adds `./node_modules/react-icons/**/*` for `/stress/third-party`, and the icon renders with `recma-mdx-share-react` 1.0.1 in the standalone copy, with both bundlers.
- **Webpack in development** (`next dev --webpack`). `/stress/native-hooks-runtime` and `/stress/native-load-order` give the same results as production, apart from S16.
- **Hot reload** (Turbopack and Webpack development).
  - An edit of the page reloads, and the plugin keeps working.
  - An edit of a natively imported `.mjs` file is not picked up until the server restarts, because Node.js caches the module. This is expected, but worth a line in the docs.

### S9 — Invalid frontmatter escapes error handling (high, fixed in beta.19)

- **Scenario.** `title: Release: 2.0` (an unquoted colon) with `parseFrontmatter: true`.
- **Observed (up to beta.18).**
  - **In the root document**, `evaluate()` *rejects* with `YAMLParseError` instead of returning `error`. `MDXRemote` with `onError` throws past `onError`, so the route answers 500.
  - **In a partial**, `evaluate()` returns the error, but the message does not say which document has it.
- **Impact.** A typo in content takes the page down although the site handles errors with `onError`.
- **Proposal (NMRC).**
  - Run frontmatter parsing inside the error handling of `evaluate`, so it returns `error` and `MDXRemote` uses `onError`.
  - Prefix the message with the document name, as compile errors already do (`error compiling MDX in /…/Note.mdx`).
- **Fixed in beta.19.** Frontmatter errors are a `FrontmatterError` (the YAML error is its `cause`), and `evaluate()` and `serialize()` return it as `error`, with `frontmatter: {}`. Observed:
  - **Root:** `[next-mdx-remote-client] error parsing the frontmatter:` followed by the YAML message, a code frame and `Line numbers do not count the opening "---": this is line 2 of the file.`
  - **Partial:** the same, with `in /stress/errors/partials/Note.mdx` after `frontmatter`.
  - `/stress/errors/frontmatter` (`MDXRemote` with `onError`) answers 200 and renders `onError` instead of `error.tsx`.
  - `error.name` is `Error`, not `FrontmatterError`; code that needs to tell the case apart can check the message or `error.cause`.

### S8 — Export and scope name clash in a partial (medium, fixed in beta.19)

- **Scenario.** The page passes `scope: { title }`. A partial declares `export const title = "Note"`. Partials inherit the root scope.
- **Observed (up to beta.18).** `SyntaxError: Identifier 'title' has already been declared`. The message names neither the document nor the cause (a scope key).
- **Impact.** A partial author cannot know which page option breaks their file, and the same partial works on another page.
- **Proposal (NMRC).** Before constructing a document, compare the scope keys with its declared names (NMRC already collects the declarations) and either:
  - leave out the scope keys that the document declares, so its own declaration wins; or
  - throw `[source composition in mdx] "title" is declared in /…/Note.mdx and also passed in scope.`
- **Fixed in beta.19** (the first option, as in `serialize`). The code of an imported document runs in a nested function, so its own declarations shadow the scope. Observed: the article renders `Article: Page title` and the partial `Partial: Note`.
  - **In the article itself** the clash stays an error, now with the reason: `Identifier 'title' has already been declared` followed by `"title" is also in "scope". Rename one of them.` (new card `errors-export-vs-scope-in-root`). The message still does not name the document; for the article this is clear from the context.

### S2 — Partials inside expressions silently leave the composed analysis (medium)

- **Scenario.** `{showFaq && <Faq />}`, a common way to show a section conditionally.
- **Observed.** The FAQ renders, but:
  - it is not a SICF instance (no ID prefix). In beta.17 `getSourceId` gave no document, so the headings looked like root headings; since beta.18 it names `Faq.mdx`;
  - it is not composed, so its headings are not in the TOC.
  - Nothing warns.
- **Impact.** The TOC is silently incomplete, and IDs can collide with root headings.
- **Proposal (NMRC).** When CAST plugins are configured, add a VFile message (warning) for each use of a `sources` component that cannot be composed: inside an expression, inline, or with children. Document the conditional pattern, with the workaround of passing the condition as a prop and rendering conditionally inside the partial.
- **Decision (beta.21).** Solved with a plugin and documented ("Show a document only sometimes" in `docs/source-composition.md`). No warning, because `evaluate` and `serialize` do not return VFile messages. The proposed workaround does not keep the TOC in step with the condition.
- **Observed** (card `guide-conditional-resolved`, `remarkMdxResolveExpressions` first in `remarkPlugins` with `getContext: getSourceContext`, `showFaq` from `scope`):
  - `showFaq: true`: the root uses `Install, Install, Callout, Changelog, Faq`. The FAQ is the instance `faq` (`faq-frequently-asked-questions`, `faq-does-acme-cli-support-windows`), and both headings are in the TOC.
  - `showFaq: false`: `Faq` is gone from the root and from the TOC. The `import` stays, so `Faq.mdx` is still compiled and ordinary rehype plugins see its headings (without an instance); it is not rendered. NMRC has added this to the docs (not checked here: `docs/` is not in the npm package).
  - The card without the plugin (`guide-conditional`) is unchanged.

### S3 — A partial used inside a sentence nests paragraphs (medium)

- **Scenario.** `Before you upgrade, <Warning />`, where `Warning.mdx` is one bold sentence.
- **Observed.** Each MDX document wraps its text in `<p>`, so the server sends `<p>Before you upgrade, <p><strong>…</strong></p></p>`.
  - Without JavaScript, the HTML parser splits it into three paragraphs.
  - With JavaScript, React reports a hydration mismatch (#418).
  - The inline use is also not an instance.
- **Impact.** A natural authoring pattern breaks hydration on the whole page.
- **Proposal (NMRC).**
  - When a `sources` component is used in text (phrasing) position and its document is a single paragraph, render the paragraph's children without the `<p>`.
  - Otherwise, warn at compile time.
- **Workaround.** Write inline partials with JSX (`<strong>…</strong>`) instead of a Markdown paragraph.
- **Decision (beta.21).** No code change; solved with the existing API and documented ("Use a document inside a sentence" in `docs/source-composition.md`). Not automatic, because the inline use and the use that stands alone share one compiled document.
- **Observed** (card `inline-span-components`): `Before you upgrade, <Warning components={{ p: "span" }} />` renders `<p>Before you upgrade, <span><strong>back up your configuration.</strong></span></p>` with `compile-once` and with `compile-per-occurrence`. One paragraph, valid HTML, `Warning.mdx` unchanged. The card without the prop still has the hydration error.

### S4 — `.md` partials are compiled as MDX (medium, fixed in beta.27)

- **Scenario.** `import Newsletter from "./partials/Newsletter.md"`, where the file is plain Markdown with an HTML comment.
- **Observed.** `error compiling MDX in /stress/markdown/partials/Newsletter.md: Unexpected character '!' …`. The whole post fails. The message is clear (file, line, code frame).
- **Impact.** Existing Markdown files cannot be reused as partials, and the extension suggests that they can.
- **Proposal (NMRC).** With `format` unset or `"detect"`, compile a source whose key ends in `.md` as Markdown (give the child VFile the key as its path). Markdown partials do not need imports. Otherwise, document that every source is MDX, whatever its extension.
- **Decision (beta.21).** Changed for `mdxOptions.format: "detect"`: a key that ends in `.md`, `.markdown` or an `mdExtensions` extension is Markdown. Without `format`, and with `"mdx"`, it stays MDX, so existing `.md` documents with `{name}` or components do not change.
- **Observed** (card `blog-markdown-detect`):
  - With `format: "detect"`, `Newsletter.md` compiles; the HTML comment is dropped.
  - In a `.md` source, an `import` line and `{name}` are plain text.
  - `<Badge />` in a `.md` source is raw HTML, and it is dropped like the comment (the text around it stays). An HTML block on its own lines (`<div>Inside a block div.</div>`) is dropped together with its text. This is the standard Markdown behavior of `@mdx-js/mdx` without `rehype-raw`.
  - An earlier NMRC note said components in a `.md` document are "normal text"; that was an error in the note, not in the docs. NMRC confirmed that the docs say components do not work in a `.md` document, and corrected the docs to say that a block of HTML is removed with its text (not checked here: `docs/` is not in the npm package).
- **Fixed in beta.27.** Without `format`, the extension of a `sources` key decides, as `"detect"` and the path of the article do. Observed: `Newsletter.md` renders without `format` (card `blog-markdown-partial`) and is an MDX syntax error with `format: "mdx"` (card `blog-markdown-as-mdx`). The table in the README section "MDX or Markdown?" was checked with a script in Node.js: every row matches, with SCF and SICF.
  - This changes existing sites: in a `.md` partial with MDX, `{props.name}` becomes plain text and components disappear, without an error. Rename it to `.mdx` or set `format: "mdx"`.

### S11 — Instance names repeat across documents on one page (medium)

- **Scenario.** A listing page renders two posts. Both use `Summary.mdx`, with SICF and the instance prefix for heading IDs.
- **Observed.** Instance names restart in every `evaluate()`. Both summaries are the `summary` instance, and `summary-summary` appears twice on the page.
- **Impact.** Duplicate IDs and wrong anchor targets on pages that render more than one document.
- **Proposal (NMRC).** An option to namespace instance names per evaluation (for example `instancePrefix: "post-1"`). Document the workaround.
- **Workaround.** Combine a page-level document key with `getSourceInstanceId` in the slug prefix.
- **Decision (beta.21).** No `instancePrefix` option; the workaround is the solution and is documented ("Several articles on one page" in `docs/source-instance-composition.md`). It also fixes root headings that repeat across articles.
- **Observed** (card `listing-article-prefix`, prefix ``name ? `${slug}-${name}-` : `${slug}-` ``): `first-shipping-a-static-site | first-summary-summary` and `second-caching-for-static-sites | second-summary-summary`, all IDs unique.

### S5 — Partials see the root's plugin data (low)

- **Scenario.** A per-document remark plugin stores `file.data.readingTime`, with `vfileDataIntoScope: ["readingTime", "words"]`. The bio partial prints `{readingTime}`.
- **Observed.** The bio prints the post's value (7 min): only the root VFile data goes into scope, and partials inherit the root scope.
- **Impact.** Per-document metadata cannot be shown inside the document that produced it.
- **Proposal (NMRC).** Apply `vfileDataIntoScope` per document (each document's own data over the inherited scope), or document that it is root-only.
- **Decision (beta.21).** By design, documented: the values come only from the article, so a header in its own document can show the article's reading time. The card is unchanged.

### S6 — Silent native fallback with a partial registry (low)

- **Scenario.** `modules: { "date-fns": { format } }` with `import { de } from "date-fns/locale"`.
- **Observed.**
  - With the default fallback, the subpath is loaded natively and works, with no signal that it bypassed the registry.
  - With `disableNativeImports`, the error is clear: `Module "date-fns/locale" is not registered`.
- **Impact.** It works in development and can fail in a standalone deployment where the package is not traced.
- **Proposal (NMRC).** In development, warn once per specifier that is loaded natively while `modules` is supplied.
- **Decision (beta.21).** No automatic warning. Documented, with a complete example of `debug: { nativeImports: true }` (README); `disableNativeImportFallback: true` turns native imports into errors. The cards are unchanged. Since beta.25 the options are `debugNativeImports: true` and `disableNativeImports: true`.

### S7 — Native bindings are not checked (low, fixed in beta.21)

- **Scenario.** `import { greet, gret } from "./badges.mjs"` (misspelled), with no registration.
- **Observed.** `gret` is `undefined`. A registry binding with the same mistake is an error (`"formatDistance" is not registered for module "date-fns"`).
- **Proposal (NMRC).** Apply the same own-property check to natively imported namespaces and throw the same message.
- **Fixed in beta.21** (with `modules` or `sources`; without them it stays standard MDX). Observed on `/stress/modules`:
  - `import { greet, gret }`: `[module resolution in mdx] Module "file:///…/content/stress/native/badges.mjs" has no export named "gret"`.
  - `import Badges` from a module without a default export, the name not used: `… has no default export`.
  - `import * as badges` is not checked: `badges.gret` is `undefined`, as documented.
  - Same in production and `next dev` with both bundlers, and in standalone output.

### S1 — Headings with an expression (low, ecosystem)

- **Scenario.**
  - `# {frontmatter.title}`
  - `### Install {props.pkg}`
  - `## What's new in {latest}`
  - `### {latest}`
- **Observed.** The page shows the values, but the slug and the TOC text use only the static text:
  - `id=""`
  - `install-install-` / `install-1-install-`
  - `whats-new-in-`
  - `changelog-`
  - TOC text `"Install "`, `""`
- **Impact.** Ugly or empty anchors and TOC entries.
- **Proposal.** This belongs to the slug and TOC plugins. NMRC already documents `unified-mdx-expression-values` as the fix. The plugins could also resolve simple expressions with `getSourceContext`.
- **Decision (beta.21).** Documented: `withExpressionValues` gives the value of `{frontmatter.title}` or `{latest}` to the slug and TOC plugins; a prop such as `{props.pkg}` is not resolved, so such a heading needs a written ID. `unified-mdx-expression-values` 1.3.0 is now installed (for S2), but `withExpressionValues` is not applied, so the S1 card is unchanged.

## Notes (expected behavior)

N1, N2 and N3 are expected behavior; no change (beta.21).

- **N1.** Expressions in code blocks stay literal: ```` ```sh npm install {props.pkg} ``` ```` shows the braces. This is MDX semantics.
- **N2.** With SCF, a partial used twice repeats its heading IDs (`about-the-author` twice). This is documented; SICF with an instance prefix avoids it.
- **N3.** An imported partial shadows a `components` entry with the same name (`Callout`), silently. This is MDX scoping.
- **N4** (changed in beta.21). A misspelled partial path under SCF ends in a native import of the `https:` key. The message says both "not registered in sources" and the native failure, and since beta.21 it ends with `Did you mean "https://example.com/stress/errors/partials/Callout.mdx"?`. Observed (card `errors-misspelled-partial-variants`): `./partials/callout.mdx` (letter case), `./partials/Callout.md` (extension) and `./Callout.mdx` (another folder) suggest `Callout.mdx`; `./partials/Banner.mdx` gets no suggestion.
- **N5.** A component that the MDX uses but nothing imports or provides (`<PricingTable plan="pro" />`) fails at render time: ``Expected component `PricingTable` to be defined: you likely forgot to import, pass, or provide it.`` This is normal `@mdx-js/mdx` behavior. `/stress/errors/missing-component` answers 500 and `onError` does not render; `next dev` shows the message, production redacts it.
  - With `recma-mdx-escape-missing-components` 1.2.8, the same MDX renders (`/stress/errors/missing-component-escaped`, beta.24, production and `next dev` with both bundlers): the missing component gets the default value `() => null`, so only the `Pricing` heading remains.
  - The plugin also hides a misspelled component name. Its `test` option limits it to chosen components.
- **N6** (decided, no change). Option names that were renamed or removed during the 3.1.0 betas, such as `disableNativeImportFallback` (now `disableNativeImports` in beta.25), are ignored at runtime without an error or a warning; only TypeScript reports them.
  - **Decision (beta.25).** NMRC needs no error or warning for the old names: the betas are new and nobody depends on them.
- **N7** (documented in beta.27). With `source: { value, path }` and no `mdxOptions.format`, a path that ends in `.md` makes the article Markdown: `{1 + 1}` stays literal, without an error (card `errors-article-path-markdown`). This comes from `@mdx-js/mdx` and did not change. `format: "mdx"` keeps the article MDX.
  - **Decision (beta.27).** Documented in the README ("MDX or Markdown?"), and a `.md` partial in `sources` now follows the same rule (S4).

## What works well

- Prop-driven partials used twice get separate instances and unique IDs.
- Wrapper partials with children keep the children as root content.
- Named exports from partials work.
- Each partial reads its own frontmatter.
- A Client Component through `modules` renders and hydrates.
- An async Server Component through `modules` renders.
- Compile errors in partials name the file, show a code frame and give the line in the file, also with frontmatter.
- With `source: { value, path }`, errors in the article name its file too (beta.26, card `errors-article-path`). An absolute path is shortened: relative to the project folder, or `.../blog/article.mdx` outside it.
- `onError` receives compile errors.
- Registry mistakes have precise messages: a missing binding, a subpath, a component without its namespace, and `disableNativeImports` without a registry.
  Since beta.26, a component without its namespace and a missing default export also say how to register the module; since beta.27 the first one covers named imports too (cards `modules-not-a-namespace` and `modules-missing-default-registry`).
- A `VFile` passed as `source` can be used again (beta.26). Up to beta.25, the compiled code replaced its value, so a second `evaluate()` failed with `Could not parse expression with acorn`. Checked with a script in Node.js, not in a route. The copy shares its `data` with the original by design; use a new `VFile` for each concurrent call.

## Documentation issues (from the audit)

Status (beta.21): D1, D2 and D5 are fixed in the docs; D3 and D4 were fixed before. Checked in the published README: no generic `MDXRemoteProps<…>`, the examples use `onError`, and the README states the Edge runtime status and that `disableImports` and `disableExports` apply only to the article. The `docs/` files are not in the package and were not checked.

- **D1.** README shows `MDXRemoteProps<TScope>` and `MDXRemoteOptions<TScope>`, but both are non-generic in beta.17.
- **D2.** README examples pass a string to the error component (`error="…"`); the `onError` component receives `{ error: Error }`.
- **D3.** README says that `disableNativeImportFallback` without a registry falls back to standard MDX; the code returns `The "disableNativeImportFallback" option requires the "modules" or "sources" option.`
- **D4.** `debug.compiledSource` exists in the types but is not documented. Since beta.25 it is `printCompiledSource`, also only in the types.
- **D5.** Missing from the public docs:
  - the rule that `disableImports` and `disableExports` apply to the root document only;
  - the rules for SICF instance name collisions;
  - the Edge runtime status;
  - which errors come back as `error` and which are thrown or happen at render time. Since beta.19 the README documents invalid frontmatter (S9).
