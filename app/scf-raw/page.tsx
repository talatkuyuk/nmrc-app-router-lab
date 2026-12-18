import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { evaluate, operateOnlyInComposedAst } from "next-mdx-remote-client/rsc";
import { format } from "date-fns";
import remarkGfm from "remark-gfm";
import remarkFlexibleToc from "remark-flexible-toc";
import rehypeFlexibleSlug from "rehype-flexible-slug";
import { components } from "@/components/mdx";
import { readToc, Toc } from "@/components/toc";
import { getPrefix } from "@/lib/document-prefix";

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
        remarkPlugins: [
          remarkGfm,
          [operateOnlyInComposedAst(remarkFlexibleToc), { prefix: getPrefix }],
        ],
        rehypePlugins: [[rehypeFlexibleSlug, { prefix: getPrefix }]],
      },
    },
  });
  if (result.error) throw result.error;

  return (
    <>
      <p className="kicker">
        Third way · raw MDX source · SCF + CAST (composed mdast)
      </p>
      <section className="panel explain" data-testid="explain">
        <code>remark-flexible-toc</code> runs only in the{" "}
        <strong>composed mdast</strong>, where every raw partial is expanded in
        place, so the TOC lists headings from all documents.{" "}
        <code>rehype-flexible-slug</code> prefixes IDs with the source document
        name. <code>Note.mdx</code> is rendered twice from one compiled module,
        so both copies share the DOM ID <code>note-heading-for-note</code>. The
        remark TOC slugs headings itself and links the second one to{" "}
        <code>#note-heading-for-note-1</code>, which does not exist on the page.
      </section>
      <div className="layout">
        <article data-testid="scf-raw">{result.content}</article>
        <aside>
          <Toc items={readToc(result.scope)} />
        </aside>
      </div>
    </>
  );
}
