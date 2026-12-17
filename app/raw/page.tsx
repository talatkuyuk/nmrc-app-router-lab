import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { MDXRemote } from "next-mdx-remote-client/rsc";
import { format } from "date-fns";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";
import { components } from "@/components/mdx";

export const dynamic = "force-dynamic";

export default async function Page() {
  const [source, introductionSource, disclaimerSource, noteSource] = await Promise.all(
    ["articles/article-1.mdx", "partials/Introduction.mdx", "partials/Disclaimer.mdx", "partials/Note.mdx"].map(
      (path) => readFile(join(process.cwd(), "content/runtime", path), "utf8"),
    ),
  );

  const sources = {
    "https://example.com/content/partials/Introduction.mdx": introductionSource,
    "https://example.com/content/partials/Disclaimer.mdx": disclaimerSource,
    "https://example.com/content/partials/Note.mdx": noteSource,
  };
  return (
    <>
      <p className="kicker">Second way · raw MDX source</p>
      <article data-testid="raw">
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
