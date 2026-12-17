import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { MDXRemote } from "next-mdx-remote-client/rsc";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";
import { components } from "@/components/mdx";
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
  return (
    <>
      <p className="kicker">First way · precompiled MDX</p>
      <article data-testid="precompiled">
        <MDXRemote
          source={source}
          components={components}
          options={{
            enableModuleResolution: true,
            modules,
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
