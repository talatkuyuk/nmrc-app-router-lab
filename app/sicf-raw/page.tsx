import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { evaluate, operateOnlyInComposedAst } from "next-mdx-remote-client/rsc";
import { format } from "date-fns";
import remarkGfm from "remark-gfm";
import remarkFlexibleToc from "remark-flexible-toc";
import rehypeFlexibleSlug from "rehype-flexible-slug";
import { components } from "@/components/mdx";
import { readToc, Toc } from "@/components/toc";
import { getZonePrefix } from "@/lib/document-prefix";

export const dynamic = "force-dynamic";

export default async function Page() {
  const [source, introductionSource, disclaimerSource, noteSource] =
    await Promise.all(
      [
        "articles/article-1.mdx",
        "partials/Introduction.mdx",
        "partials/Disclaimer.mdx",
        "partials/Note.mdx",
      ].map((path) =>
        readFile(join(process.cwd(), "content/runtime", path), "utf8"),
      ),
    );

  const sources = {
    "https://example.com/content/partials/Introduction.mdx": introductionSource,
    "https://example.com/content/partials/Disclaimer.mdx": disclaimerSource,
    "https://example.com/content/partials/Note.mdx": noteSource,
  };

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
        remarkPlugins: [
          remarkGfm,
          [operateOnlyInComposedAst(remarkFlexibleToc), { prefix: getZonePrefix }],
        ],
        rehypePlugins: [[rehypeFlexibleSlug, { prefix: getZonePrefix }]],
      },
    },
  });
  if (result.error) throw result.error;

  return (
    <>
      <p className="kicker">
        Fourth way · raw MDX source · SICF + CAST (composed mdast)
      </p>
      <section className="panel explain" data-testid="explain">
        Same plugins as <code>/scf-raw</code>, but SICF compiles every static{" "}
        <code>&lt;Note /&gt;</code> occurrence separately and gives each one a
        Composition Zone. The prefix comes from{" "}
        <code>getSourceZone(node).occurrenceId</code>, so the two copies get{" "}
        <code>note-heading-for-note</code> and{" "}
        <code>note-1-heading-for-note</code>. The composed remark TOC slugs the
        same prefixed text, so every link has exactly one target.
      </section>
      <div className="layout">
        <article data-testid="sicf-raw">{result.content}</article>
        <aside>
          <Toc items={readToc(result.scope)} />
        </aside>
      </div>
    </>
  );
}
