import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  evaluate,
  MDXRemote,
  type ModuleNamespace,
} from "next-mdx-remote-client/rsc";
import { format } from "date-fns";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";
import { components } from "@/components/mdx";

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
          rehypePlugins: [rehypeSlug],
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
  return (
    <>
      <p className="kicker">Third way · manually evaluated MDX namespaces</p>
      <article data-testid="evaluated">
        <MDXRemote
          source={source}
          components={components}
          options={{
            enableModuleResolution: true,
            modules,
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
