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
import { getPrefix } from "@/lib/document-prefix";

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
      enableSourceComposition: true,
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
          [rehypeFlexibleSlug, { prefix: getPrefix }],
          operateOnlyInComposedAst(rehypeFlexibleToc),
        ],
      },
    },
  });
  if (result.error) throw result.error;

  return (
    <>
      <p className="kicker">Third way · automatic raw MDX discovery · SCF + CAST (composed HAST)</p>
      <section className="panel explain" data-testid="explain">
        <code>rehype-flexible-toc</code> runs only in the{" "}
        <strong>composed HAST</strong>, which is assembled from each document&apos;s
        final HAST. It reads the IDs that <code>rehype-flexible-slug</code>{" "}
        already assigned instead of generating new ones, so every link points to
        an existing ID. Both <em>Heading For Note</em> entries link to{" "}
        <code>#note-heading-for-note</code>, which exists twice in the DOM.
      </section>
      <div className="layout">
        <article data-testid="scf-raw-glob">{result.content}</article>
        <aside>
          <Toc items={readToc(result.scope)} />
        </aside>
      </div>
    </>
  );
}
