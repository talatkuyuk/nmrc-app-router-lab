import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { evaluate } from "next-mdx-remote-client/rsc";
import remarkGfm from "remark-gfm";
import remarkFlexibleToc from "remark-flexible-toc";
import rehypeFlexibleSlug from "rehype-flexible-slug";
import { components } from "@/components/mdx";
import { readToc, Toc } from "@/components/toc";
import * as IntroductionModule from "@/content/precompiled/partials/Introduction.mdx";
import * as DisclaimerModule from "@/content/precompiled/partials/Disclaimer.mdx";

const modules = {
  "https://example.com/content/partials/Introduction.mdx": IntroductionModule,
  "https://example.com/content/partials/Disclaimer.mdx": DisclaimerModule,
};

export const dynamic = "force-dynamic";

export default async function Page() {
  const source = await readFile(
    join(process.cwd(), "content/precompiled/articles/article-1.mdx"),
    "utf8",
  );

  const result = await evaluate({
    source,
    components,
    options: {
      enableModuleResolution: true,
      modules,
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
      <p className="kicker">First way · precompiled MDX · MRF only</p>
      <section className="panel explain" data-testid="explain">
        SCF and CAST are <strong>off</strong>. <code>remark-flexible-toc</code>{" "}
        runs as an ordinary plugin on the root article only. The partials are
        compiled by <code>@next/mdx</code> at build time and arrive as opaque
        namespaces, so their headings (<em>Disclaimer</em>,{" "}
        <em>Heading For Note</em>) are rendered but cannot appear in the TOC.
      </section>
      <div className="layout">
        <article data-testid="mrf-with-loader">{result.content}</article>
        <aside>
          <Toc items={readToc(result.scope)} />
        </aside>
      </div>
    </>
  );
}
