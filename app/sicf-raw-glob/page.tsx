import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { evaluate, operateOnlyInComposedAst } from "next-mdx-remote-client/rsc";
import { format } from "date-fns";
import remarkGfm from "remark-gfm";
import rehypeFlexibleSlug from "rehype-flexible-slug";
import rehypeFlexibleToc from "rehype-flexible-toc";

import { sources } from "@/lib/raw-partials";
import { components } from "@/components/mdx";
import { readToc, Toc } from "@/components/toc";
import { getZonePrefix } from "@/lib/document-prefix";

export const dynamic = "force-dynamic";

export default async function Page() {
  const source = await readFile(
    join(process.cwd(), "content/runtime/articles/article-1.mdx"),
    "utf8",
  );

  const result = await evaluate({
    source,
    components,
    options: {
      enableSourceInstanceComposition: true,
      enableComposedAst: true,
      sources,
      enableModuleResolution: true,
      modules: { "date-fns": { format } },
      nativeModuleImportFallback: false,
      parseFrontmatter: true,
      scope: {
        author: "Alice",
        notice: "The information may change over time.",
      },
      vfileDataIntoScope: "toc",
      mdxOptions: {
        baseUrl: "https://example.com/content/articles/article-1.mdx",
        remarkPlugins: [remarkGfm],
        rehypePlugins: [
          [rehypeFlexibleSlug, { prefix: getZonePrefix }],
          operateOnlyInComposedAst(rehypeFlexibleToc),
        ],
      },
    },
  });
  if (result.error) throw result.error;

  return (
    <>
      <p className="kicker">Fourth way · automatic raw MDX discovery · SICF + CAST (composed HAST)</p>
      <section className="panel explain" data-testid="explain">
        Same plugins as <code>/scf-raw-glob</code>, but with SICF. Each static{" "}
        <code>&lt;Note /&gt;</code> occurrence is compiled separately, so{" "}
        <code>rehype-flexible-slug</code> assigns <code>note-heading-for-note</code>{" "}
        and <code>note-1-heading-for-note</code> from their Composition Zones.{" "}
        <code>rehype-flexible-toc</code> reads those IDs in the{" "}
        <strong>composed HAST</strong>, so the two entries link to two
        different headings.
      </section>
      <div className="layout">
        <article data-testid="sicf-raw-glob">{result.content}</article>
        <aside>
          <Toc items={readToc(result.scope)} />
        </aside>
      </div>
    </>
  );
}
