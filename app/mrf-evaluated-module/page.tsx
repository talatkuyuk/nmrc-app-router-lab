import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { evaluate, type ModuleNamespace } from "next-mdx-remote-client/rsc";
import { format } from "date-fns";
import remarkGfm from "remark-gfm";
import remarkFlexibleToc from "remark-flexible-toc";
import rehypeFlexibleSlug from "rehype-flexible-slug";
import { components } from "@/components/mdx";
import { readToc, Toc } from "@/components/toc";

const partialPaths = ["Note.mdx", "Introduction.mdx", "Disclaimer.mdx"];

export const dynamic = "force-dynamic";

export default async function Page() {
  const modules: Record<string, ModuleNamespace> = {
    "date-fns": { format },
  };

  for (const filename of partialPaths) {
    const source = await readFile(
      join(process.cwd(), "content/runtime/partials", filename),
      "utf8",
    );
    const baseUrl = `https://example.com/content/partials/${filename}`;

    const result = await evaluate({
      source,
      components,
      options: {
        enableModuleResolution: true,
        modules,
        nativeModuleImportFallback: false,
        parseFrontmatter: true,
        scope: {
          author: "Alice",
          notice: "The information may change over time.",
        },
        mdxOptions: {
          baseUrl,
          remarkPlugins: [remarkGfm],
          rehypePlugins: [rehypeFlexibleSlug],
        },
      },
    });

    if (result.error) throw result.error;
    modules[baseUrl] = result.mod;
  }

  const source = await readFile(
    join(process.cwd(), "content/runtime/articles/article-1.mdx"),
    "utf8",
  );
  const result = await evaluate({
    source,
    components,
    options: {
      enableModuleResolution: true,
      modules,
      nativeModuleImportFallback: false,
      parseFrontmatter: true,
      scope: {
        author: "Alice",
        notice: "The information may change over time.",
      },
      vfileDataIntoScope: "toc",
      mdxOptions: {
        baseUrl: "https://example.com/content/articles/article-1.mdx",
        remarkPlugins: [remarkGfm, remarkFlexibleToc],
        rehypePlugins: [rehypeFlexibleSlug],
      },
    },
  });
  if (result.error) throw result.error;

  return (
    <>
      <p className="kicker">
        Second way · manually evaluated MDX namespaces · MRF only
      </p>
      <section className="panel explain" data-testid="explain">
        SCF and CAST are <strong>off</strong>. Every partial is evaluated
        separately and registered as a namespace, so{" "}
        <code>remark-flexible-toc</code> on the root article only sees{" "}
        <em>Article content</em>. The partials&apos; headings are rendered but
        never reach the root TOC.
      </section>
      <div className="layout">
        <article data-testid="mrf-evaluated-module">{result.content}</article>
        <aside>
          <Toc items={readToc(result.scope)} />
        </aside>
      </div>
    </>
  );
}
