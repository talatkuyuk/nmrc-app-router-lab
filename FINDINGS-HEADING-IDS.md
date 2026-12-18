# Findings: duplicate heading IDs and broken TOC links with NMRC SCF + CAST

## Context

Consumer app: Next.js 16.5.1 App Router, React 19.3.1, Node 24.22.3.

Packages (exact):

- next-mdx-remote-client 3.1.0-beta.5
- mdast-util-compose 1.1.0, hast-util-compose 1.0.0, unified-ast-transform 1.1.0
- remark-flexible-toc 1.4.0, rehype-flexible-toc 1.0.0, rehype-flexible-slug 1.0.0

Line numbers below refer to the published `dist/` files of these versions.

Fixture: the root article statically imports `Introduction.mdx` and `Disclaimer.mdx`. Both of them import `Note.mdx`. Note starts with `### Heading For Note`. All three partials are raw `sources` (SCF on, CAST on).

`getPrefix(node)` = basename of `getNodeDocumentId(node)` + "-"; root nodes get "" (`lib/document-prefix.ts`).

Two TOC setups:

- `/scf-raw`: `remarkPlugins: [[operateOnlyInComposedAst(remarkFlexibleToc), { prefix: getPrefix }]]`, `rehypePlugins: [[rehypeFlexibleSlug, { prefix: getPrefix }]]`
- `/scf-raw-glob`: `rehypePlugins: [[rehypeFlexibleSlug, { prefix: getPrefix }], operateOnlyInComposedAst(rehypeFlexibleToc)]`

## Summary

There are two independent problems. Neither is a bug in NMRC's document identity, in `operateInComposedAst` / CAST, or in the plugins' `prefix` option.

1. **Duplicate DOM IDs.** These occur on every page, including precompiled (`@next/mdx`) and manually evaluated MDX without SCF. The cause is the MDX model "compile a module once, render it many times": the heading ID is baked in at compile time.
2. **Broken TOC link `#note-heading-for-note-1`.** This occurs only with remark-flexible-toc in the composed mdast. remark-flexible-toc predicts IDs with one slugger for the whole composition, while rehype-flexible-slug assigned the real IDs with one slugger per document.

## Problem 1: duplicate DOM IDs (`note-heading-for-note` ×2)

Root cause:

- **Note.mdx is compiled and executed once per evaluation.** In `rsc/prepare-raw-mdx-modules.js`:
  - 15–16: the `prepared[key]` cache skips keys that are already prepared.
  - 45: there is a single `evaluateDocument` call per key.
  - 61: `prepared[key] = result.mod`.

  Introduction and Disclaimer therefore receive the same namespace through the modules proxy (`rsc/evaluate-with-source-composition.js:86`).
- **The ID is assigned once per document in the ordinary rehype stage.** In `rehype-flexible-slug/dist/index.js`, line 11 creates a new `GithubSlugger` for each run (= each document), and lines 27–30 write `properties.id`.
- **The ID is part of the compiled JSX.** `Content` rendered twice (`evaluate-with-source-composition.js:107`) emits the same ID twice.

Not the cause:

- **NMRC document identity.** `lib/source-composition/composed-ast.js:162-171` (`observe`) associates ordinary nodes with `sourceKey` (the registry key); the root gets `undefined`. `mdast-util-compose/dist/index.js:250-251` (`claimNode`) sets the same `sourceId` on every occurrence clone. Identity is per document by design, not per occurrence, and that is semantically correct for a "document id".
- **CAST.** The composed tree is analysis-only. `composed-ast.js:173-188` (`finish`) only copies `file.data` into scope; nothing is projected back into the rendered output.
- **The `prefix` option.** Without any prefix the DOM still has `heading-for-note` twice (experiment H1).

Evidence that this is not SCF-specific: with `@next/mdx` precompiled partials and with manually evaluated namespaces (no SCF), both Note headings also share `id="heading-for-note"`.

NMRC docs already state this: "Repeated occurrences of one component can produce repeated DOM IDs."

## Problem 2: broken composed remark TOC link (`/scf-raw` only)

| Stage | Produces the ID | Slugger scope | Result for the 2nd Note heading |
|---|---|---|---|
| DOM | rehype-flexible-slug, ordinary stage | per document (`index.js:11`) | `note-heading-for-note` |
| Composed remark TOC | remark-flexible-toc | one per composition (`index.js:95`) | `note-heading-for-note-1` → no target |

remark-flexible-toc `dist/index.js:111-116` derives `href` by re-slugging ("match rehype-slug"), unless `data.hProperties.id` already exists (line 112). That prediction holds for a single document. In CAST, one run spans several documents, so the dedupe counter diverges from the real per-document slugging. The same divergence would also happen for equal heading texts in different documents.

rehype-flexible-toc `dist/index.js:111-117` reads the existing `properties.id`, so `/scf-raw-glob` has no broken links. It still links both entries to the duplicated ID, and the browser resolves `:target` to the first element.

## Experiments

Same sources, `evaluate()` + `renderToStaticMarkup`:

| Experiment | Broken TOC href | Duplicate DOM ID |
|---|---|---|
| Current `/scf-raw` setup | `note-heading-for-note-1` | `note-heading-for-note` |
| H1: no prefix anywhere | `heading-for-note-1` | `heading-for-note` |
| H2: ordinary remark plugin writes `data.hProperties.id` per document (own slugger, same prefix) | none | `note-heading-for-note` |
| H3: one document per occurrence (Disclaimer imports `NoteInDisclaimer.mdx`, same source under a 2nd key) | none | none |

The H2 plugin used:

```js
function remarkHeadingIds({ prefix }) {
  return (tree) => {
    const slugger = new GithubSlugger();
    visit(tree, "heading", (node) => {
      node.data ??= {};
      node.data.hProperties ??= {};
      node.data.hProperties.id ??= slugger.slug(prefix(node) + toString(node));
    });
  };
}
```

`getNodeDocumentId` works in the ordinary remark stage because `observe().beforeRemark` runs `associate()` first.

## Recommendations

### remark-flexible-toc

- Document that in composed / multi-document trees it re-slugs with one slugger and can diverge from per-document slugging. Recommend supplying IDs via `hProperties.id` in the ordinary stage, or using rehype-flexible-toc.
- Optional: an option that never generates slugs and only uses `hProperties.id` (skip or flag headings without one).

### rehype-flexible-slug

- When the collected text is empty (e.g. `# {frontmatter.title}`, whose text does not exist at rehype time), it still writes `id=""` (`index.js:27`). An empty `id` is invalid HTML. Suggest skipping assignment when the slug is empty.

### NMRC (enhancement, not a bug fix)

- Duplicate DOM IDs cannot be fixed statically while one compiled module renders several times.
- Option A: an opt-in SCF mode that instantiates a raw source per static occurrence, with an occurrence identity such as `.../Note.mdx#2` exposed via `getNodeDocumentId` or a new `getNodeOccurrenceId`. H3 shows this makes both DOM IDs and composed TOC hrefs unique and consistent. Trade-offs:
  - N compilations instead of one.
  - "One namespace per source" semantics change; dynamic `import()` reuse currently returns the same namespace as the static import.
  - Exports and identity per occurrence.
- Exposing occurrence identity only in the composed tree is not sufficient on its own, because rendering does not come from the composed tree.
- Docs: in the CAST/TOC example, recommend a rehype-stage TOC (or remark IDs via `hProperties`) instead of re-slugging remark TOC, and mention the per-document vs per-composition slugger mismatch next to the existing repeated-ID caveat.

### Plugin numbering (observation, not a bug)

- Both TOC plugins count the skipped h1 in `numbering` (`[1, 2]` for the 2nd h2 under the title).
- An h3 before any h2 is numbered under an implicit h2 (`1.1`).
- Consumers must drop the first position to display `1.`, `2.`, `2.1.`. Consider documenting this, or adding a numbering option relative to the first included level.

## Validation of the beta.5 API in production (for the NMRC docs' "pending" notes)

With Next.js 16.5.1 production builds (`next build` + `next start`), both Turbopack and Webpack pass 96/96 Playwright tests (JS on and off). Covered:

- MRF: precompiled and evaluated namespaces, a package (`date-fns`) registry, named exports, alias vs scope, dynamic `import()` from the registry, registry-only missing registration error, `modules` without its flag.
- SCF: raw `sources` manual and bundler-discovered (`import.meta.glob` with `?raw` / `webpackContext` + `asset/source`), inherited scope/frontmatter/VFile data, bare key `"shared-note"` (relative imports resolve against the root base), native fallback with SCF alone, dynamic `import()` reusing a prepared source, dynamically-only reached source rejected, circular dependency error, same key in both registries error, `sources` without its flag.
- SCF + MRF: mixed registry.
- CAST: `operateOnlyInComposedAst` across nested documents with `getNodeDocumentId`, `operateInComposedAst` both phases vs only composed, composed HAST reading ordinary rehype IDs, `enableComposedAst` without SCF.
- CSR: `serialize({ enableModuleResolution })` + `MDXClient` with a client-side `modules` registry, SSR and hydration.

Native fallback in production worked with the full project tree under `next start`; standalone output was not tested.
