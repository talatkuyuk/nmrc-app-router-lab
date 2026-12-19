import { readFile } from "node:fs/promises";
import { join } from "node:path";
import Link from "next/link";
import { evaluate, operateOnlyInComposedAst } from "next-mdx-remote-client/rsc";
import remarkGfm from "remark-gfm";
import rehypeFlexibleSlug from "rehype-flexible-slug";
import rehypeFlexibleToc from "rehype-flexible-toc";

import { sources } from "@/lib/footnote-partials";
import { components } from "@/components/mdx";
import { readToc, Toc } from "@/components/toc";
import { getPrefix, getZonePrefix } from "@/lib/document-prefix";
import { FootnoteReport } from "./footnote-report";

export const dynamic = "force-dynamic";

/**
 * One document per request, so IDs from different variants never meet in one
 * DOM. The default matches /sicf-raw-glob: SICF + CAST.
 */
const VARIANTS = {
  "sicf-cast": { label: "SICF + CAST", sicf: true, cast: true },
  sicf: { label: "SICF, CAST off", sicf: true, cast: false },
  "scf-cast": { label: "SCF + CAST", sicf: false, cast: true },
  scf: { label: "SCF, CAST off", sicf: false, cast: false },
} as const;

type VariantId = keyof typeof VARIANTS;

/** The first heading of each partial: where a nested document starts in the DOM. */
const OPENERS = ["Introduction", "Disclaimer", "Heading For Note"];

function isVariant(value: unknown): value is VariantId {
  return typeof value === "string" && Object.hasOwn(VARIANTS, value);
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { variant: requested } = await searchParams;
  const id: VariantId = isVariant(requested) ? requested : "sicf-cast";
  const variant = VARIANTS[id];

  const source = await readFile(
    join(process.cwd(), "content/runtime/footnotes/article.mdx"),
    "utf8",
  );

  const result = await evaluate({
    source,
    components,
    options: {
      ...(variant.sicf
        ? { enableSourceInstanceComposition: true }
        : { enableSourceComposition: true }),
      enableComposedAst: variant.cast,
      sources,
      parseFrontmatter: true,
      scope: {
        author: "Alice",
        notice: "The information may change over time.",
      },
      vfileDataIntoScope: "toc",
      mdxOptions: {
        baseUrl: "https://example.com/content/footnotes/article.mdx",
        // GFM footnotes with their default options: no footnote plugin.
        remarkPlugins: [remarkGfm],
        rehypePlugins: [
          [rehypeFlexibleSlug, { prefix: variant.sicf ? getZonePrefix : getPrefix }],
          // A CAST wrapper without enableComposedAst is a configuration error.
          ...(variant.cast ? [operateOnlyInComposedAst(rehypeFlexibleToc)] : []),
        ],
      },
    },
  });
  if (result.error) throw result.error;

  return (
    <>
      <p className="kicker">Footnotes · automatic raw MDX discovery · {variant.label}</p>
      <nav aria-label="Variants" data-testid="variants">
        {Object.entries(VARIANTS).map(([key, { label }]) =>
          key === id ? (
            <strong key={key} aria-current="page">
              {label}
            </strong>
          ) : (
            <Link key={key} href={`/footnotes-raw-glob?variant=${key}`}>
              {label}
            </Link>
          ),
        )}
      </nav>
      <section className="panel explain" data-testid="explain">
        The plugins of <code>/sicf-raw-glob</code> plus the default GFM
        footnotes of <code>remark-gfm</code>, with no footnote plugin. Article,
        Introduction, Disclaimer and Note each define a different{" "}
        <code>[^info]</code>; Note references it twice. Note occurs three
        times: in Introduction, in Disclaimer and in Article. The report below
        resolves every footnote link the way a browser does: to the first
        element with that ID.
      </section>
      <div className="layout">
        <article data-testid="footnotes-raw-glob" data-variant={id}>
          {result.content}
        </article>
        <aside>
          {variant.cast ? (
            <Toc items={readToc(result.scope)} />
          ) : (
            <p className="toc muted" data-testid="toc-off">
              No composed TOC: <code>rehype-flexible-toc</code> runs only in the
              composed HAST, which needs CAST.
            </p>
          )}
        </aside>
      </div>
      <FootnoteReport articleTestId="footnotes-raw-glob" openers={OPENERS} />
    </>
  );
}
