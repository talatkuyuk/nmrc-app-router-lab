import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { MDXRemote } from "next-mdx-remote-client/rsc";
import { format } from "date-fns";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";

import { sources } from "./partials";
import { components } from "@/components/mdx";

export const dynamic = "force-dynamic";

export default async function Page() {
  const source = await readFile(
    join(process.cwd(), "content/runtime/articles/article-1.mdx"),
    "utf8",
  );

  return (
    <>
      <p className="kicker">Second way · automatic raw MDX discovery</p>
      <article data-testid="raw-glob">
        <MDXRemote
          source={source}
          components={components}
          options={{
            enableSourceComposition: true,
            sources,
            enableModuleResolution: true,
            modules: { "date-fns": { format } },
            nativeModuleImportFallback: false,
            parseFrontmatter: true,
            scope: {
              author: "Alice",
              notice: "The information may change over time.",
            },
            mdxOptions: {
              baseUrl: "https://example.com/content/articles/article-1.mdx",
              remarkPlugins: [remarkGfm],
              rehypePlugins: [rehypeSlug],
            },
          }}
        />
      </article>
    </>
  );
}
