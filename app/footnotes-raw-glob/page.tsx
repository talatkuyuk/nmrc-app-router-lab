import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { evaluate, operateOnlyInComposedAst } from "next-mdx-remote-client/rsc";
import remarkGfm from "remark-gfm";
import rehypeFlexibleSlug from "rehype-flexible-slug";
import rehypeFlexibleToc from "rehype-flexible-toc";

import { sources } from "@/lib/footnote-partials";
import { components } from "@/components/mdx";
import { readToc, Toc } from "@/components/toc";
import { getZonePrefix } from "@/lib/document-prefix";
import { rehypeZoneFootnotes } from "@/lib/rehype-zone-footnotes";
import { createMergedFootnotes } from "@/lib/rehype-merged-footnotes";
import { FootnoteReport } from "./footnote-report";

export const dynamic = "force-dynamic";

export default async function Page() {
  // Holds the footnotes of this one evaluation: never share it between requests.
  const footnotes = createMergedFootnotes();

  const source = await readFile(
    join(process.cwd(), "content/runtime/footnotes/article.mdx"),
    "utf8",
  );

  const result = await evaluate({
    source,
    components: footnotes.withFootnotes(components),
    options: {
      enableSourceInstanceComposition: true,
      enableComposedAst: true,
      sources,
      parseFrontmatter: true,
      scope: {
        author: "Alice",
        notice: "The information may change over time.",
      },
      vfileDataIntoScope: "toc",
      mdxOptions: {
        baseUrl: "https://example.com/content/footnotes/article.mdx",
        // Plain GFM footnotes, gathered in one section at the end of the
        // root: rehypeZoneFootnotes makes every ID unique per occurrence
        // (ordinary plugin, once per document); rehypeCollectFootnotes takes
        // the definitions out of every document and makes identical ones one
        // entry; rehypeNumberFootnotes numbers the entries in reading order,
        // which only the composed tree has.
        remarkPlugins: [remarkGfm],
        rehypePlugins: [
          [rehypeFlexibleSlug, { prefix: getZonePrefix }],
          rehypeZoneFootnotes,
          footnotes.rehypeCollectFootnotes,
          operateOnlyInComposedAst(footnotes.rehypeNumberFootnotes),
          operateOnlyInComposedAst(rehypeFlexibleToc),
        ],
      },
    },
  });
  if (result.error) throw result.error;

  return (
    <>
      <p className="kicker">Footnotes · automatic raw MDX discovery · SICF + CAST</p>
      <section className="panel explain" data-testid="explain">
        The plugins of <code>/sicf-raw-glob</code> plus GFM footnotes from{" "}
        <code>remark-gfm</code>. Every document defines its own footnotes.
        Article, Introduction (as <code>[^intro]</code>) and Disclaimer define
        the same text, and Note, which occurs three times, references its own
        twice. <code>rehypeZoneFootnotes</code> prefixes the IDs of each
        occurrence (<code>note-1-user-content-fn-info</code>), so each one is
        unique. <code>lib/rehype-merged-footnotes.ts</code> gathers all definitions in
        one &quot;Footnotes&quot; section, numbered in reading order across
        documents; identical definitions are one entry with one backlink per
        reference. The report below resolves every footnote link the way a
        browser does.
      </section>
      <div className="layout">
        <article data-testid="footnotes-raw-glob">{result.content}</article>
        <aside>
          <Toc items={readToc(result.scope)} />
        </aside>
      </div>
      <FootnoteReport articleTestId="footnotes-raw-glob" />
    </>
  );
}
